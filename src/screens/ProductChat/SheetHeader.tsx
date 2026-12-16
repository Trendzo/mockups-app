import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components';
import { colors, radii, spacing } from '../../theme/theme';

/** The panel look every product-chat sheet shares: white, rounded top, a grab handle and a title. */
export const sheetStyle = {
  backgroundColor: colors.surface,
  borderTopLeftRadius: radii.sheet,
  borderTopRightRadius: radii.sheet,
  padding: spacing.lg,
  gap: spacing.md,
} as const;

export function SheetHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.handle} />
      <AppText variant="cardTitle" color={colors.ink}>{title}</AppText>
      {subtitle ? <AppText variant="body" color={colors.meta}>{subtitle}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.hairline, marginBottom: spacing.sm },
});
