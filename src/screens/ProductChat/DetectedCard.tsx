import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, PressableScale, PrimaryButton } from '../../components';
import type { ProductChatChip, ProductChatPrompt } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { Photo } from './Photo';

/**
 * "Here is what I found": everything the assistant read from the photos in one card. Rows are
 * tappable to correct, colours show the hero photo each one got, and one tap accepts it all.
 */
export function DetectedCard({ prompt, disabled, onChip, onEdit, onSplit }: {
  prompt: ProductChatPrompt;
  disabled: boolean;
  onChip: (chip: ProductChatChip) => void;
  onEdit: (field: string) => void;
  /** Start a separate chat with the photos of other products. */
  onSplit?: (urls: string[]) => void;
}) {
  const spec = prompt.detected;
  if (!spec) return null;
  const [accept, ...rest] = prompt.chips;
  return (
    <View style={[styles.card, disabled && styles.disabled]} pointerEvents={disabled ? 'none' : 'auto'}>
      <AppText variant="meta" color={colors.meta}>
        ✨ Read from {spec.photoCount} photo{spec.photoCount === 1 ? '' : 's'}. Tap a line to change it.
      </AppText>
      {spec.rows.map(row => (
        <PressableScale key={row.key} disabled={!row.editField} style={styles.row}
          onPress={() => row.editField && onEdit(row.editField)} accessibilityRole="button"
          accessibilityLabel={`${row.label}: ${row.value}. Change`}>
          <AppText variant="meta" color={colors.meta} style={styles.label}>{row.label}</AppText>
          <AppText variant="bodyMedium" color={colors.ink} style={styles.value} numberOfLines={2}>
            {row.value}
          </AppText>
          {row.ai ? <AppText variant="meta" color={colors.meta}>✨</AppText> : null}
        </PressableScale>
      ))}
      {spec.colors.length > 1 ? (
        <View style={styles.colors}>
          <AppText variant="meta" color={colors.meta}>{spec.colors.length} colours found</AppText>
          <View style={styles.tiles}>
            {spec.colors.map(c => (
              <View key={c.name} style={styles.tile}>
                <Photo url={c.heroUrl} style={styles.tilePhoto} label={`${c.name} photo`} />
                <View style={styles.tileLabel}>
                  <View style={[styles.dot, { backgroundColor: c.hex ?? colors.cardGray }]} />
                  <AppText variant="meta" color={colors.ink} numberOfLines={1}>{c.name}</AppText>
                </View>
                <AppText variant="meta" color={colors.meta}>{c.photoCount} photo{c.photoCount === 1 ? '' : 's'}</AppText>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {spec.leftoverCount > 0 ? (
        <View style={styles.note}>
          <AppText variant="meta" color="#5E4306">
            {spec.leftoverCount} photo{spec.leftoverCount === 1 ? '' : 's'} look like a different product and
            {spec.leftoverCount === 1 ? ' was' : ' were'} left out.
          </AppText>
          {onSplit && spec.leftoverUrls?.length ? (
            <PressableScale onPress={() => onSplit(spec.leftoverUrls!)} style={styles.split} accessibilityRole="button">
              <AppText variant="meta" color={colors.ink}>Start a new chat with {spec.leftoverUrls.length === 1 ? 'it' : 'them'}</AppText>
            </PressableScale>
          ) : null}
        </View>
      ) : null}
      {accept ? <PrimaryButton label={accept.label} onPress={() => onChip(accept)} disabled={disabled} /> : null}
      {rest.map(chip => (
        <PrimaryButton key={chip.id} label={chip.label} tone="ghost" onPress={() => onChip(chip)} disabled={disabled} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  disabled: { opacity: 0.5 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.hairline,
  },
  label: { width: 76 },
  value: { flex: 1 },
  colors: { gap: spacing.xs },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: 88, gap: 2 },
  tilePhoto: { width: 88, height: 110, borderRadius: radii.sm },
  tileLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: colors.hairline },
  note: { padding: spacing.sm, borderRadius: radii.sm, backgroundColor: '#FFF6E0', gap: spacing.xs },
  split: { alignSelf: 'flex-start', paddingVertical: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.surface },
});
