import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, PressableScale, PrimaryButton } from '../../components';
import { colors, radii, spacing } from '../../theme/theme';

/** Edits to a live product wait here until the retailer confirms them. */
export function PendingBar({ summary, busy, onApply, onDiscard }: {
  summary: string[];
  busy: boolean;
  onApply: () => void;
  onDiscard: () => void;
}) {
  return (
    <View style={styles.bar}>
      <View style={styles.head}>
        <AppText variant="bodyMedium" color={colors.ink}>
          {summary.length} change{summary.length === 1 ? '' : 's'} not live yet
        </AppText>
        <PressableScale onPress={onDiscard} disabled={busy} accessibilityRole="button" hitSlop={8}>
          <AppText variant="meta" color={colors.meta}>Discard</AppText>
        </PressableScale>
      </View>
      {summary.map(line => <AppText key={line} variant="meta" color={colors.meta} numberOfLines={2}>{line}</AppText>)}
      <PrimaryButton label="Update live product" onPress={onApply} disabled={busy} loading={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, gap: spacing.xs,
    borderRadius: radii.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
