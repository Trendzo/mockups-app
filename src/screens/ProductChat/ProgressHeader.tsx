import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components';
import type { ProductChatPrompt } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { progressLabel } from './labels';

/** "Step 3 of 7 · Category" with a thin bar, so the retailer always knows how far along they are. */
export function ProgressHeader({ prompt }: { prompt: ProductChatPrompt }) {
  const { done, total } = prompt.progress;
  const fraction = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <View style={styles.wrap} accessibilityRole="progressbar"
      accessibilityLabel={progressLabel(prompt.field, done, total)}
      accessibilityValue={{ min: 0, max: total, now: done }}>
      <AppText variant="meta" color={colors.meta}>{progressLabel(prompt.field, done, total)}</AppText>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(fraction * 100)}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.screenH, paddingBottom: spacing.sm, gap: spacing.xs },
  track: { height: 4, borderRadius: radii.pill, backgroundColor: colors.hairline, overflow: 'hidden' },
  fill: { height: 4, borderRadius: radii.pill, backgroundColor: colors.ink },
});
