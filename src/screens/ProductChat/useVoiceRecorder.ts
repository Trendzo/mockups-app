import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import { errorMessage } from '../../api/request';
import { transcribeProductChat } from '../../api/catalogManagement';
import { voiceRecorderNative } from '../../native/voiceRecorder';
import { ensureMicrophonePermission } from '../../utils/permissions';
import { createVoiceController, initialVoiceState, voiceReducer } from './voiceController';

/**
 * Mic button logic for the product chat. `getSessionId` resolves (creating the chat if needed)
 * the session the transcript is requested for. The transcript is handed to `onTranscript` to be
 * placed in the message box for editing; it is never sent automatically.
 */
export function useVoiceRecorder(
  getSessionId: () => Promise<string>, onTranscript: (text: string) => void,
) {
  const [state, dispatch] = useReducer(voiceReducer, initialVoiceState);
  const phase = useRef(state.phase);
  phase.current = state.phase;
  const getSession = useRef(getSessionId);
  const deliver = useRef(onTranscript);
  getSession.current = getSessionId;
  deliver.current = onTranscript;

  const controller = useMemo(() => {
    if (!voiceRecorderNative) return null;
    return createVoiceController({
      ensurePermission: ensureMicrophonePermission,
      native: voiceRecorderNative,
      transcribe: async clip => {
        const id = await getSession.current();
        return (await transcribeProductChat(id, { uri: clip.path })).text;
      },
      now: Date.now,
      describeError: e => errorMessage(e, 'Could not turn that recording into text. Try again, or type your message.'),
    }, dispatch);
  }, []);

  // A recording must never outlive the screen or keep the mic open in the background.
  useEffect(() => {
    if (!controller) return undefined;
    const sub = AppState.addEventListener('change', next => {
      // Not while asking for permission: Android's dialog briefly backgrounds the app.
      if (next !== 'active' && phase.current === 'recording') void controller.cancel();
    });
    return () => { sub.remove(); void controller.cancel(); };
  }, [controller]);

  const start = useCallback(() => controller?.start(text => deliver.current(text)), [controller]);
  const stop = useCallback(() => controller?.stop(), [controller]);
  const cancel = useCallback(() => controller?.cancel(), [controller]);
  return { state, available: !!controller, start, stop, cancel };
}
