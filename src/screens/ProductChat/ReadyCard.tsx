import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, PrimaryButton } from '../../components';
import type { ProductChatDraft } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { priceText } from './DraftHeader';

/**
 * The last card: everything required is in. Publish is the one big action; studio photos are an
 * optional extra rather than a step, and they run in the background tray.
 */
export function ReadyCard({ draft, canGenerateMockups, hasJob, busy, onGenerate, onPublish }: {
  draft: ProductChatDraft | null;
  canGenerateMockups: boolean;
  hasJob: boolean;
  busy: 'publishing' | 'generating' | 'other' | null;
  onGenerate: (mode: 'without_model' | 'with_model', modelGender?: 'her' | 'him') => void;
  onPublish: () => void;
}) {
  const [styleOpen, setStyleOpen] = useState(false);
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
      {canGenerateMockups && !hasJob ? (
        styleOpen ? (
          <View style={styles.options}>
            <AppText variant="meta" color={colors.meta}>Optional: studio photos from your first photo. They are made in the background.</AppText>
            <PrimaryButton label="Product shots" tone="surface" disabled={!!busy}
              onPress={() => { setStyleOpen(false); onGenerate('without_model'); }} />
            <PrimaryButton label="On a female model" tone="surface" disabled={!!busy}
              onPress={() => { setStyleOpen(false); onGenerate('with_model', 'her'); }} />
            <PrimaryButton label="On a male model" tone="surface" disabled={!!busy}
              onPress={() => { setStyleOpen(false); onGenerate('with_model', 'him'); }} />
            <PrimaryButton label="Not now" tone="ghost" onPress={() => setStyleOpen(false)} />
          </View>
        ) : (
          <PrimaryButton label="Add studio photos" tone="ghost" onPress={() => setStyleOpen(true)}
            loading={busy === 'generating'} disabled={!!busy} />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  options: { gap: spacing.sm },
});
