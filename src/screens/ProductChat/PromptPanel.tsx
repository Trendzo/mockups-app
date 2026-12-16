import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Chip, PrimaryButton } from '../../components';
import type { ProductChatChip, ProductChatPrompt } from '../../api/catalogManagement';
import { colors, spacing } from '../../theme/theme';

type Props = {
  prompt: ProductChatPrompt;
  disabled: boolean;
  onChip: (chip: ProductChatChip) => void;
  onBrowse: (kind: 'category' | 'brand') => void;
  onSkip: () => void;
  onSkipAll: () => void;
  onGallery: () => void;
  onCamera: () => void;
};

/**
 * The answers the assistant is offering for its current question. Tapping a chip sends it as an
 * action: the server applies it directly, so it is instant and can never be misheard.
 */
export function PromptPanel({ prompt, disabled, onChip, onBrowse, onSkip, onSkipAll, onGallery, onCamera }: Props) {
  // The photo-reading and sizes/price/stock cards render their own controls.
  if (prompt.kind === 'detected' || prompt.kind === 'variantGrid') return null;
  const hasAny = prompt.kind === 'photos' || prompt.chips.length > 0 || prompt.browse || prompt.allowSkip || prompt.hint;
  if (!hasAny) return null;
  return (
    <View style={[styles.wrap, disabled && styles.disabled]} pointerEvents={disabled ? 'none' : 'auto'}>
      {prompt.kind === 'photos' ? (
        <View style={styles.photoButtons}>
          <PrimaryButton label="Take a photo" onPress={onCamera} disabled={disabled} />
          <PrimaryButton label="Choose from gallery" tone="surface" onPress={onGallery} disabled={disabled} />
        </View>
      ) : null}
      {prompt.kind === 'review' && prompt.chips.length ? (
        <AppText variant="meta" color={colors.meta}>Want to change something?</AppText>
      ) : null}
      {prompt.chips.length || prompt.browse || prompt.allowSkip ? (
        <View style={styles.chips}>
          {prompt.chips.map(chip => <Chip key={chip.id} label={chip.label} onPress={() => onChip(chip)} />)}
          {prompt.browse ? (
            <Chip label={prompt.browse === 'category' ? 'Browse all categories' : 'Browse all brands'}
              onPress={() => onBrowse(prompt.browse!)} />
          ) : null}
          {prompt.allowSkip ? <Chip label="Skip" onPress={onSkip} /> : null}
          {prompt.canSkipAll ? <Chip label="Skip all, review now" onPress={onSkipAll} /> : null}
        </View>
      ) : null}
      {prompt.hint ? <AppText variant="meta" color={colors.meta}>{prompt.hint}. Type or tap the mic.</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, paddingTop: spacing.xs },
  disabled: { opacity: 0.5 },
  photoButtons: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
