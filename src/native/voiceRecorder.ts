import { NativeModules, Platform } from 'react-native';

export type VoiceClip = { path: string; durationMs: number };

/** The first-party Android recorder (android/.../VoiceRecorderModule.kt). */
export type VoiceRecorderNative = {
  start(): Promise<void>;
  /** Rejects with code `too_short` when no audio was captured yet. */
  stop(): Promise<VoiceClip>;
  cancel(): Promise<void>;
  deleteFile(path: string): Promise<void>;
};

/** Undefined on iOS (no recorder yet) and in tests: the mic button is simply not shown. */
export const voiceRecorderNative: VoiceRecorderNative | undefined =
  Platform.OS === 'android' ? (NativeModules.VoiceRecorder as VoiceRecorderNative | undefined) : undefined;
