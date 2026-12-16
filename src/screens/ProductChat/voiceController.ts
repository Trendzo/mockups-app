/**
 * Voice-note state machine for the product chat, kept free of React so every transition can be
 * unit-tested: idle → requesting → recording → transcribing → idle (any step can fall to an error).
 *
 * A recording is ALWAYS cleaned up: the clip file is deleted after upload (or on any failure), the
 * microphone is released on cancel, and a stale transcript from a cancelled attempt is dropped.
 */
import type { PermissionOutcome } from '../../utils/permissions';
import type { VoiceClip, VoiceRecorderNative } from '../../native/voiceRecorder';

export const MAX_VOICE_MS = 60_000;
export const MIN_VOICE_MS = 1_000;

export type VoicePhase = 'idle' | 'requesting' | 'recording' | 'transcribing';
export type VoiceState = {
  phase: VoicePhase;
  elapsedMs: number;
  error: string | null;
  /** The OS will not ask again: show an "Open settings" shortcut next to the error. */
  blocked: boolean;
};

export const initialVoiceState: VoiceState = { phase: 'idle', elapsedMs: 0, error: null, blocked: false };

export type VoiceEvent =
  | { type: 'request' }
  | { type: 'recording' }
  | { type: 'tick'; elapsedMs: number }
  | { type: 'transcribing' }
  | { type: 'done' }
  | { type: 'fail'; message: string; blocked?: boolean };

export function voiceReducer(state: VoiceState, event: VoiceEvent): VoiceState {
  switch (event.type) {
    case 'request':
      return state.phase === 'idle' ? { phase: 'requesting', elapsedMs: 0, error: null, blocked: false } : state;
    case 'recording':
      return state.phase === 'requesting' ? { ...state, phase: 'recording', elapsedMs: 0 } : state;
    case 'tick':
      return state.phase === 'recording' ? { ...state, elapsedMs: event.elapsedMs } : state;
    case 'transcribing':
      return state.phase === 'recording' ? { ...state, phase: 'transcribing' } : state;
    case 'done':
      return initialVoiceState;
    case 'fail':
      return { phase: 'idle', elapsedMs: 0, error: event.message, blocked: !!event.blocked };
  }
}

/** "0:07" */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export type VoiceDeps = {
  ensurePermission(): Promise<PermissionOutcome>;
  native: VoiceRecorderNative;
  /** Upload the clip and return the transcript text. */
  transcribe(clip: VoiceClip): Promise<string>;
  now(): number;
  /** Message off an error thrown by `transcribe`. */
  describeError(error: unknown): string;
};

export type VoiceController = {
  /** Ask for the mic and start recording. `onTranscript` receives the text once recording stops. */
  start(onTranscript: (text: string) => void): Promise<void>;
  /** Stop recording and transcribe it (also what the 60 s cap calls). */
  stop(): Promise<void>;
  /** Throw the recording away; nothing is uploaded. */
  cancel(): Promise<void>;
};

type InternalPhase = 'idle' | 'requesting' | 'recording' | 'closing' | 'transcribing';

export function createVoiceController(
  deps: VoiceDeps, dispatch: (event: VoiceEvent) => void,
): VoiceController {
  let phase: InternalPhase = 'idle';
  let startedAt = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  // Bumped by cancel() so anything still in flight from an older attempt is discarded.
  let attempt = 0;
  let deliver: (text: string) => void = () => {};

  const clearTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
  const discard = (path: string) => deps.native.deleteFile(path).catch(() => {});
  const failIdle = (event: Extract<VoiceEvent, { type: 'fail' }>) => { phase = 'idle'; dispatch(event); };

  const stop = async (): Promise<void> => {
    if (phase !== 'recording') return;
    phase = 'closing';
    clearTimer();
    const mine = attempt;
    let clip: VoiceClip;
    try {
      clip = await deps.native.stop();
    } catch (e) {
      const tooShort = (e as { code?: unknown })?.code === 'too_short';
      failIdle({ type: 'fail', message: tooShort ? TOO_SHORT : 'The recording could not be saved. Please try again, or type instead.' });
      return;
    }
    if (mine !== attempt) { await discard(clip.path); return; }
    if (clip.durationMs < MIN_VOICE_MS) {
      await discard(clip.path);
      failIdle({ type: 'fail', message: TOO_SHORT });
      return;
    }
    phase = 'transcribing';
    dispatch({ type: 'transcribing' });
    try {
      const text = await deps.transcribe(clip);
      if (mine !== attempt) return;
      phase = 'idle';
      dispatch({ type: 'done' });
      deliver(text);
    } catch (e) {
      if (mine !== attempt) return;
      failIdle({ type: 'fail', message: deps.describeError(e) });
    } finally {
      await discard(clip.path);
    }
  };

  const start = async (onTranscript: (text: string) => void): Promise<void> => {
    if (phase !== 'idle') return;
    phase = 'requesting';
    dispatch({ type: 'request' });
    const mine = ++attempt;
    deliver = onTranscript;
    let outcome: PermissionOutcome;
    try {
      outcome = await deps.ensurePermission();
    } catch {
      if (mine === attempt) failIdle({ type: 'fail', message: 'Could not check microphone access. You can type instead.' });
      return;
    }
    if (mine !== attempt) return;
    if (outcome !== 'granted') {
      failIdle(outcome === 'blocked'
        ? { type: 'fail', blocked: true, message: 'Microphone access is turned off for this app. Turn it on in Settings, or type instead.' }
        : { type: 'fail', message: 'The microphone permission is needed to record. You can type instead.' });
      return;
    }
    try {
      await deps.native.start();
    } catch {
      if (mine === attempt) failIdle({ type: 'fail', message: 'Could not start the microphone. Another app may be using it. Try again, or type instead.' });
      return;
    }
    if (mine !== attempt) { await deps.native.cancel().catch(() => {}); return; }
    startedAt = deps.now();
    phase = 'recording';
    dispatch({ type: 'recording' });
    timer = setInterval(() => {
      const elapsedMs = deps.now() - startedAt;
      dispatch({ type: 'tick', elapsedMs });
      if (elapsedMs >= MAX_VOICE_MS) void stop();
    }, 250);
  };

  const cancel = async (): Promise<void> => {
    if (phase === 'idle') return;
    const wasRecording = phase === 'recording';
    attempt += 1;
    clearTimer();
    phase = 'idle';
    dispatch({ type: 'done' });
    if (wasRecording) await deps.native.cancel().catch(() => {});
  };

  return { start, stop, cancel };
}

const TOO_SHORT = 'That was too short. Hold on a little longer, then tap stop.';
