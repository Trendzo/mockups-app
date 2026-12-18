import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '../../components';
import type { ProductChatChip, ProductChatPrompt } from '../../api/catalogManagement';
import { spacing } from '../../theme/theme';

type Props = {
  prompt: ProductChatPrompt;
  disabled: boolean;
  onChip: (chip: ProductChatChip) => void;
  onBrowse: (kind: 'category' | 'brand') => void;
  onSkip: () => void;
  onSkipAll: () => void;
  /** Offered while the draft has no photos yet, so details can come first and photos whenever. */
  onAddPhotos?: () => void;
  /** Screen-level shortcuts (Studio photos, Add another product) shown after the server's chips. */
  extra?: Array<{ label: string; onPress: () => void }>;
};

/**
 * Quick replies, docked just above the composer in one swipeable row so they never push the
 * conversation around. A tap is sent as an action: the server applies it directly, so it is
 * instant and can never be misheard.
 */
export function PromptPanel({ prompt, disabled, onChip, onBrowse, onSkip, onSkipAll, onAddPhotos, extra = [] }: Props) {
  const any = prompt.chips.length > 0 || extra.length > 0 || !!prompt.browse || prompt.allowSkip || !!onAddPhotos;
  if (!any) return null;
  return (
    <View style={disabled ? styles.disabled : undefined} pointerEvents={disabled ? 'none' : 'auto'}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.row}>
        {onAddPhotos ? <Chip label="Add photos" onPress={onAddPhotos} /> : null}
        {prompt.chips.map(chip => <Chip key={chip.id} label={chip.label} onPress={() => onChip(chip)} />)}
        {prompt.browse ? (
          <Chip label={prompt.browse === 'category' ? 'Browse all categories' : 'Browse all brands'}
            onPress={() => onBrowse(prompt.browse!)} />
        ) : null}
        {prompt.allowSkip ? <Chip label="Skip" onPress={onSkip} /> : null}
        {prompt.canSkipAll ? <Chip label="Skip all, review now" onPress={onSkipAll} /> : null}
        {extra.map(item => <Chip key={item.label} label={item.label} onPress={item.onPress} />)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  disabled: { opacity: 0.5 },
  row: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
});
