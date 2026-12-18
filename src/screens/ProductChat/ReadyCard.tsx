import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Icon, PressableScale, PrimaryButton } from '../../components';
import type { ProductChatDraft } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { priceText } from './DraftHeader';

/**
 * The last card: everything required is in. Publish is the one big action; studio photos are an
 * optional extra from the header button.
 */
export function ReadyCard({ draft, busy, onPublish, onStudio }: {
  draft: ProductChatDraft | null;
  busy: 'publishing' | 'other' | null;
  onPublish: () => void;
  /** Offered when studio photos can be made. */
  onStudio?: (() => void) | undefined;
}) {
  const checks = draft ? [
    draft.name ? draft.name : null,
    draft.categoryLabel,
    priceText(draft),
    draft.colors.length > 1 ? `${draft.colors.length} colours` : null,
    draft.sizes.length ? `Sizes ${draft.sizes.join(', ')}` : null,
    draft.stockTotal > 0 ? `${draft.stockTotal} in stock` : null,
  ].filter((x): x is string => !!x) : [];
  return (
    <View style={styles.card}>
      <AppText variant="bodyMedium" color={colors.success}>Ready to publish</AppText>
      {checks.map(line => (
        <AppText key={line} variant="body" color={colors.ink}>✓ {line}</AppText>
      ))}
      <PrimaryButton label="Publish product" onPress={onPublish} loading={busy === 'publishing'} disabled={!!busy} />
      {onStudio ? (
        <PressableScale onPress={onStudio} style={styles.studio} accessibilityRole="button">
          <Icon name="sparkles-outline" size={18} color={colors.ink} />
          <AppText variant="bodyMedium" color={colors.ink}>Studio photos</AppText>
          <AppText variant="meta" color={colors.meta}>optional</AppText>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  studio: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 44,
    borderRadius: radii.pill, backgroundColor: colors.canvas,
  },
});
