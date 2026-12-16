import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, PressableScale, PrimaryButton } from '../../components';
import type { ProductChatSession } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';

/** What is still needed to go live, plus Open product / Generate mockups / Publish. */
export function ReviewCard({ session, canGenerateMockups, busy, onRefresh, onOpenProduct, onGenerate, onPublish }: {
  session: ProductChatSession;
  canGenerateMockups: boolean;
  busy: 'publishing' | 'generating' | 'other' | null;
  onRefresh: () => void;
  onOpenProduct: () => void;
  onGenerate: (mode: 'without_model' | 'with_model', modelGender?: 'her' | 'him') => void;
  onPublish: () => void;
}) {
  const [styleOpen, setStyleOpen] = useState(false);
  const readiness = session.readiness;
  if (!readiness || !session.listingId) return null;
  const noPhoto = readiness.publishIssues.some(issue => issue.code === 'gallery_required');
  return (
    <View style={styles.card}>
      <AppText variant="bodyMedium" color={colors.ink}>
        {readiness.canPublish ? 'Ready for your review' : 'Still needed to go live'}
      </AppText>
      {readiness.publishIssues.map(issue => (
        <AppText key={issue.code} variant="body" color={colors.meta}>• {issue.message}</AppText>
      ))}
      <PressableScale onPress={onRefresh} style={styles.refresh} accessibilityRole="button">
        <AppText variant="meta" color={colors.ink}>Refresh checklist</AppText>
      </PressableScale>
      <PrimaryButton label="Open product" tone="ghost" onPress={onOpenProduct} />
      {canGenerateMockups && !session.mockupJob && !session.isPublished && !noPhoto ? (
        styleOpen ? (
          <View style={styles.options}>
            <AppText variant="bodyMedium" color={colors.ink}>Choose a mockup style</AppText>
            <AppText variant="body" color={colors.meta}>Uses the first product photo as the reference.</AppText>
            <PrimaryButton label="Product shots" tone="surface" disabled={!!busy}
              onPress={() => { setStyleOpen(false); onGenerate('without_model'); }} />
            <PrimaryButton label="On her model" tone="surface" disabled={!!busy}
              onPress={() => { setStyleOpen(false); onGenerate('with_model', 'her'); }} />
            <PrimaryButton label="On him model" tone="surface" disabled={!!busy}
              onPress={() => { setStyleOpen(false); onGenerate('with_model', 'him'); }} />
            <PrimaryButton label="Cancel" tone="ghost" onPress={() => setStyleOpen(false)} />
          </View>
        ) : (
          <PrimaryButton label="Generate mockups" tone="surface" onPress={() => setStyleOpen(true)}
            loading={busy === 'generating'} disabled={!!busy} />
        )
      ) : null}
      {readiness.canPublish && !session.isPublished ? (
        <PrimaryButton label="Publish product" onPress={onPublish} loading={busy === 'publishing'} disabled={!!busy} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  refresh: { alignSelf: 'flex-start', paddingVertical: spacing.sm },
  options: { gap: spacing.sm },
});
