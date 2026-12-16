/**
 * Product-chat voice notes: the reducer, and the controller that drives the native recorder.
 * The controller is exercised with fake dependencies so every path (permission refusals, short
 * clips, cancels, the 60 s cap, upload failures) and its cleanup can be checked without a device.
 */
import {
  createVoiceController, formatElapsed, initialVoiceState, MAX_VOICE_MS, voiceReducer,
  type VoiceDeps, type VoiceEvent, type VoiceState,
} from '../src/screens/ProductChat/voiceController';

describe('voiceReducer', () => {
  const run = (events: VoiceEvent[]): VoiceState => events.reduce(voiceReducer, initialVoiceState);

  test('walks idle → requesting → recording → transcribing → idle', () => {
    expect(run([{ type: 'request' }]).phase).toBe('requesting');
    expect(run([{ type: 'request' }, { type: 'recording' }]).phase).toBe('recording');
    expect(run([{ type: 'request' }, { type: 'recording' }, { type: 'tick', elapsedMs: 4200 }]).elapsedMs).toBe(4200);
    expect(run([{ type: 'request' }, { type: 'recording' }, { type: 'transcribing' }]).phase).toBe('transcribing');
    expect(run([{ type: 'request' }, { type: 'recording' }, { type: 'transcribing' }, { type: 'done' }])).toEqual(initialVoiceState);
  });

  test('ignores events that do not fit the current phase', () => {
    expect(run([{ type: 'recording' }])).toEqual(initialVoiceState);
    expect(run([{ type: 'tick', elapsedMs: 900 }])).toEqual(initialVoiceState);
    expect(run([{ type: 'transcribing' }])).toEqual(initialVoiceState);
    expect(run([{ type: 'request' }, { type: 'request' }]).phase).toBe('requesting');
  });

  test('a failure returns to idle with the message, and a new attempt clears it', () => {
    const failed = run([{ type: 'request' }, { type: 'fail', message: 'nope', blocked: true }]);
    expect(failed).toEqual({ phase: 'idle', elapsedMs: 0, error: 'nope', blocked: true });
    expect(voiceReducer(failed, { type: 'request' })).toEqual({ phase: 'requesting', elapsedMs: 0, error: null, blocked: false });
  });
});

test('formatElapsed shows minutes and seconds', () => {
  expect(formatElapsed(0)).toBe('0:00');
  expect(formatElapsed(7_400)).toBe('0:07');
  expect(formatElapsed(60_000)).toBe('1:00');
  expect(formatElapsed(-5)).toBe('0:00');
});

describe('createVoiceController', () => {
  let clock = 0;
  let events: VoiceEvent[];
  let native: { start: jest.Mock; stop: jest.Mock; cancel: jest.Mock; deleteFile: jest.Mock };
  let deps: VoiceDeps & { ensurePermission: jest.Mock; transcribe: jest.Mock };
  const got = jest.fn();
  const last = () => events.at(-1);

  beforeEach(() => {
    jest.useFakeTimers();
    clock = 0;
    events = [];
    got.mockReset();
    native = {
      start: jest.fn().mockResolvedValue(undefined),
      stop: jest.fn().mockResolvedValue({ path: 'file:///cache/voice-1.aac', durationMs: 4000 }),
      cancel: jest.fn().mockResolvedValue(undefined),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };
    deps = {
      ensurePermission: jest.fn().mockResolvedValue('granted'),
      native,
      transcribe: jest.fn().mockResolvedValue('blue kurta 599 rupees'),
      now: () => clock,
      describeError: e => (e as Error).message,
    };
  });
  afterEach(() => jest.useRealTimers());

  const make = () => createVoiceController(deps, e => events.push(e));

  test('records, transcribes, hands over the text, and deletes the clip', async () => {
    const voice = make();
    await voice.start(got);
    expect(native.start).toHaveBeenCalledTimes(1);
    clock = 4000;
    jest.advanceTimersByTime(250);
    expect(events).toContainEqual({ type: 'tick', elapsedMs: 4000 });
    await voice.stop();
    expect(deps.transcribe).toHaveBeenCalledWith({ path: 'file:///cache/voice-1.aac', durationMs: 4000 });
    expect(got).toHaveBeenCalledWith('blue kurta 599 rupees');
    expect(native.deleteFile).toHaveBeenCalledWith('file:///cache/voice-1.aac');
    expect(last()).toEqual({ type: 'done' });
  });

  test('a refused permission says so and never touches the microphone', async () => {
    deps.ensurePermission.mockResolvedValue('denied');
    await make().start(got);
    expect(native.start).not.toHaveBeenCalled();
    expect(last()).toMatchObject({ type: 'fail', message: expect.stringMatching(/permission is needed/i) });
    expect((last() as { blocked?: boolean }).blocked).toBeUndefined();
  });

  test('a blocked permission offers the settings shortcut', async () => {
    deps.ensurePermission.mockResolvedValue('blocked');
    await make().start(got);
    expect(last()).toMatchObject({ type: 'fail', blocked: true, message: expect.stringMatching(/Settings/) });
  });

  test('the microphone failing to start is reported', async () => {
    native.start.mockRejectedValue(new Error('in use'));
    const voice = make();
    await voice.start(got);
    expect(last()).toMatchObject({ type: 'fail', message: expect.stringMatching(/Could not start the microphone/) });
    await voice.start(got); // the controller is usable again
    expect(native.start).toHaveBeenCalledTimes(2);
  });

  test('a clip the recorder calls too short, or under a second, is rejected without uploading', async () => {
    native.stop.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'too_short' }));
    const voice = make();
    await voice.start(got);
    await voice.stop();
    expect(last()).toMatchObject({ type: 'fail', message: expect.stringMatching(/too short/) });

    native.stop.mockResolvedValueOnce({ path: 'file:///cache/voice-2.aac', durationMs: 600 });
    await voice.start(got);
    await voice.stop();
    expect(deps.transcribe).not.toHaveBeenCalled();
    expect(native.deleteFile).toHaveBeenCalledWith('file:///cache/voice-2.aac');
    expect(got).not.toHaveBeenCalled();
  });

  test('cancelling while recording releases the microphone and uploads nothing', async () => {
    const voice = make();
    await voice.start(got);
    await voice.cancel();
    expect(native.cancel).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(2000);
    expect(deps.transcribe).not.toHaveBeenCalled();
    expect(last()).toEqual({ type: 'done' });
    expect(events.filter(e => e.type === 'tick')).toHaveLength(0);
  });

  test('cancelling while transcribing drops the transcript and still deletes the clip', async () => {
    let finish!: (text: string) => void;
    deps.transcribe.mockReturnValue(new Promise<string>(resolve => { finish = resolve; }));
    const voice = make();
    await voice.start(got);
    const stopping = voice.stop();
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    await voice.cancel();
    finish('late words');
    await stopping;
    expect(got).not.toHaveBeenCalled();
    expect(native.deleteFile).toHaveBeenCalledWith('file:///cache/voice-1.aac');
  });

  test('a failed upload reports the server message and still deletes the clip', async () => {
    deps.transcribe.mockRejectedValue(new Error('I could not hear anything in that recording.'));
    const voice = make();
    await voice.start(got);
    await voice.stop();
    expect(last()).toEqual({ type: 'fail', message: 'I could not hear anything in that recording.' });
    expect(native.deleteFile).toHaveBeenCalledWith('file:///cache/voice-1.aac');
    expect(got).not.toHaveBeenCalled();
  });

  test('stops by itself at the 60 second cap and delivers the transcript', async () => {
    const voice = make();
    await voice.start(got);
    clock = MAX_VOICE_MS;
    jest.advanceTimersByTime(250);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(native.stop).toHaveBeenCalledTimes(1);
    await jest.runOnlyPendingTimersAsync();
    expect(got).toHaveBeenCalledWith('blue kurta 599 rupees');
  });

  test('a second start while one is running is ignored', async () => {
    const voice = make();
    await voice.start(got);
    await voice.start(got);
    expect(native.start).toHaveBeenCalledTimes(1);
  });
});
