import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText, Banner, Icon, PressableScale } from '../../components';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, spacing } from '../../theme/theme';
import { useKeyboardHeight } from '../../utils/useKeyboardHeight';
import { formatElapsed, MAX_VOICE_MS, type VoiceState } from './voiceController';
import { Photo } from './Photo';

type Props = {
  text: string;
  onText: (text: string) => void;
  photos: string[];
  onRemovePhoto: (url: string) => void;
  /** A request is in flight: everything except cancelling a recording is disabled. */
  busy: boolean;
  uploading: boolean;
  onGallery: () => void;
  onCamera: () => void;
  onSend: () => void;
  voice: { state: VoiceState; available: boolean; start: () => void; stop: () => void; cancel: () => void };
  onOpenSettings: () => void;
  placeholder: string;
};

function IconButton({ name, label, onPress, disabled, filled }: {
  name: string; label: string; onPress: () => void; disabled?: boolean; filled?: boolean;
}) {
  return (
    <PressableScale onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.iconButton, filled && styles.iconFilled, disabled && styles.iconDisabled]}>
      <Icon name={name} size={22} color={filled ? colors.accentInk : colors.ink} />
    </PressableScale>
  );
}

/**
 * Where the retailer types, attaches photos, or records a voice note. A transcript is placed
 * in the text box for editing and is never sent on its own.
 */
/**
 * Space under the bottom-most control: the gesture/nav bar when the keyboard is closed (the activity
 * runs edge-to-edge), nothing extra while it is open (the keyboard already sits above that bar).
 */
export function useBottomSpace(): number {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  return (keyboard > 0 ? 0 : insets.bottom) + spacing.md;
}

export function Composer(props: Props) {
  const bottom = useBottomSpace();
  const { voice } = props;
  const recording = voice.state.phase === 'recording';
  const working = voice.state.phase === 'requesting' || voice.state.phase === 'transcribing';
  const canSend = !props.busy && !working && (props.text.trim().length > 0 || props.photos.length > 0);

  return (
    <View style={[styles.composer, { paddingBottom: bottom }]}>
      {voice.state.error ? (
        <Banner tone="warning" title="Voice message" message={voice.state.error}
          {...(voice.state.blocked ? { actionLabel: 'Open settings', onAction: props.onOpenSettings } : {})} />
      ) : null}
      {props.photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoRow}>
          {props.photos.map(url => (
            <View key={url}>
              <Photo url={url} style={styles.photo} label="Photo to send" />
              <PressableScale onPress={() => props.onRemovePhoto(url)} style={styles.remove}
                accessibilityRole="button" accessibilityLabel="Remove this photo">
                <Icon name="close" size={14} color={colors.accentInk} />
              </PressableScale>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {recording ? (
        <View style={styles.recording} accessibilityLiveRegion="polite">
          <View style={styles.dot} />
          <AppText variant="bodyMedium" color={colors.ink} style={styles.timer}>
            {formatElapsed(voice.state.elapsedMs)} / {formatElapsed(MAX_VOICE_MS)}
          </AppText>
          <AppText variant="meta" color={colors.meta} style={styles.recordingHint}>Speak your product details</AppText>
          <IconButton name="trash-outline" label="Cancel recording" onPress={voice.cancel} />
          <IconButton name="stop" label="Stop and turn into text" onPress={voice.stop} filled />
        </View>
      ) : working ? (
        <View style={styles.recording} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.ink} />
          <AppText variant="body" color={colors.meta} style={styles.recordingHint}>
            {voice.state.phase === 'requesting' ? 'Opening the microphone…' : 'Turning your voice into text…'}
          </AppText>
          {voice.state.phase === 'transcribing' ? (
            <IconButton name="close" label="Cancel" onPress={voice.cancel} />
          ) : null}
        </View>
      ) : (
        <View style={styles.row}>
          <IconButton name="image-outline" label="Add photos from your gallery" onPress={props.onGallery}
            disabled={props.busy} />
          <IconButton name="camera-outline" label="Take a photo" onPress={props.onCamera} disabled={props.busy} />
          <TextInput value={props.text} onChangeText={props.onText} multiline placeholder={props.placeholder}
            placeholderTextColor={colors.meta} style={styles.input} editable={!props.busy}
            accessibilityLabel="Message" />
          {props.uploading ? <ActivityIndicator color={colors.ink} /> : null}
          {!canSend && voice.available ? (
            <IconButton name="mic-outline" label="Record a voice message" onPress={voice.start} disabled={props.busy} />
          ) : (
            <IconButton name="send" label="Send message" onPress={props.onSend} disabled={!canSend} filled />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  composer: {
    paddingHorizontal: spacing.md, paddingTop: spacing.md, gap: spacing.sm,
    backgroundColor: colors.surface, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  iconFilled: { backgroundColor: colors.ink },
  iconDisabled: { opacity: 0.4 },
  input: {
    flex: 1, maxHeight: 120, minHeight: 40, paddingVertical: 9, paddingHorizontal: spacing.md, fontSize: 15,
    color: colors.ink, backgroundColor: colors.canvas, borderRadius: 20,
  },
  photoRow: { gap: spacing.sm },
  photo: { width: 56, height: 72, borderRadius: radii.sm, backgroundColor: colors.hairline },
  remove: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  recording: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.danger },
  timer: { minWidth: 84 },
  recordingHint: { flex: 1 },
});
