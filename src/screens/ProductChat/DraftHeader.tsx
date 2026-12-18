import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Icon, PressableScale } from '../../components';
import type { DraftMissing, ProductChatDraft } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { Photo } from './Photo';

const GENDER = { her: 'Her', him: 'Him', unisex: 'Everyone' } as const;
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** "₹899" or "₹799 – ₹899" when colours/sizes are priced differently. */
export function priceText(draft: ProductChatDraft): string | null {
  if (!draft.pricePaise) return null;
  const { min, max } = draft.pricePaise;
  return min === max ? rupees(min) : `${rupees(min)} – ${rupees(max)}`;
}

/** Honest completeness: a thin bar that fills with each required step, green once everything is in. */
function Progress({ done, total }: { done: number; total: number }) {
  const complete = total > 0 && done >= total;
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel={`${done} of ${total} steps done`}
      accessibilityValue={{ min: 0, max: total, now: done }}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%` }, complete && styles.fillDone]} />
      </View>
      <AppText variant="meta" color={complete ? colors.success : colors.meta}>{done}/{total}</AppText>
    </View>
  );
}

/**
 * The always-visible lane: what the product looks like right now, and what is still missing.
 * Each missing item is a tap that asks the question here in the chat, never a trip to a form.
 */
export function DraftHeader({ draft, blockers, disabled, live, onMissing, onOpenEditor }: {
  draft: ProductChatDraft;
  /** The product is published: show a Live badge instead of the publish checklist. */
  live?: boolean;
  /** Reasons the server will refuse to publish that are not a missing field (e.g. studio photos waiting for review). */
  blockers: string[];
  disabled: boolean;
  onMissing: (item: DraftMissing) => void;
  onOpenEditor: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const price = priceText(draft);
  const summary = [
    draft.categoryLabel,
    draft.gender ? GENDER[draft.gender] : null,
  ].filter(Boolean).join(' · ');
  const facts = [
    price,
    draft.colors.length > 1 ? `${draft.colors.length} colours` : null,
    draft.stockTotal > 0 ? `${draft.stockTotal} in stock` : null,
  ].filter(Boolean).join(' · ');
  const required = draft.missing.filter(m => !m.optional && (m.action || m.id === 'photos'));
  const optional = draft.missing.filter(m => m.optional && m.action);
  return (
    <View style={styles.wrap}>
      <PressableScale onPress={() => setOpen(v => !v)} style={styles.row} accessibilityRole="button"
        accessibilityLabel={open ? 'Collapse your draft' : 'Expand your draft'}>
        <Photo url={draft.heroUrl} style={styles.hero} label="Cover photo" />
        <View style={styles.flex}>
          <AppText variant="bodyMedium" color={draft.name ? colors.ink : colors.meta} numberOfLines={1}>
            {draft.name || 'Your product'}
          </AppText>
          <AppText variant="meta" color={colors.meta} numberOfLines={1}>
            {facts || summary || `${draft.photoCount} photo${draft.photoCount === 1 ? '' : 's'}`}
          </AppText>
          {live ? <AppText variant="meta" color={colors.success}>● Live</AppText>
            : <Progress done={draft.progress.done} total={draft.progress.total} />}
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.meta} />
      </PressableScale>

      {open ? (
        <View style={styles.body}>
          {summary ? <AppText variant="meta" color={colors.meta}>{summary}</AppText> : null}
          {draft.colors.length ? (
            <View style={styles.swatches}>
              {draft.colors.map(c => (
                <View key={c.name} style={styles.swatch}>
                  <Photo url={c.heroUrl} style={styles.swatchPhoto} label={`${c.name} photo`} />
                  <View style={styles.swatchLabel}>
                    <View style={[styles.dot, { backgroundColor: c.hex ?? colors.cardGray }]} />
                    <AppText variant="meta" color={colors.ink} numberOfLines={1}>{c.name}</AppText>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {draft.sizes.length ? (
            <AppText variant="meta" color={colors.meta}>Sizes: {draft.sizes.join(', ')}</AppText>
          ) : null}
          {optional.length ? (
            <View style={styles.chips}>
              {optional.map(m => (
                <PressableScale key={m.id} disabled={disabled} onPress={() => onMissing(m)} style={styles.optionalChip}>
                  <AppText variant="meta" color={colors.meta}>+ {m.label}</AppText>
                </PressableScale>
              ))}
            </View>
          ) : null}
          <PressableScale onPress={() => setMenu(v => !v)} style={styles.more} accessibilityRole="button">
            <AppText variant="meta" color={colors.meta}>{menu ? 'Less' : 'More'}</AppText>
          </PressableScale>
          {menu ? (
            <PressableScale onPress={onOpenEditor} style={styles.menuItem} accessibilityRole="button">
              <AppText variant="meta" color={colors.ink}>Open in the product editor (everything can be done here in chat)</AppText>
            </PressableScale>
          ) : null}
        </View>
      ) : null}

      {required.length ? (
        <View style={styles.missing}>
          <AppText variant="meta" color={colors.meta}>Still needed:</AppText>
          {required.map(m => (
            <PressableScale key={m.id} disabled={disabled} onPress={() => onMissing(m)} style={styles.missingChip}
              accessibilityRole="button" accessibilityLabel={`Add ${m.label}`}>
              <AppText variant="meta" color={colors.ink}>{m.label}</AppText>
            </PressableScale>
          ))}
        </View>
      ) : live ? (
        <View style={styles.ready}>
          <AppText variant="meta" color={colors.success}>Live. Tell me what to change; it goes live when you confirm.</AppText>
        </View>
      ) : blockers.length ? (
        <View style={styles.blocked}>
          <AppText variant="meta" color="#5E4306">Before you can publish: {blockers.join(' ')}</AppText>
        </View>
      ) : (
        <View style={styles.ready}>
          <AppText variant="meta" color={colors.success}>Everything needed is in. Ready to publish.</AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: {
    marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.sm, borderRadius: radii.card,
    backgroundColor: colors.surface, gap: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hero: { width: 52, height: 66, borderRadius: radii.sm },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: 4 },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.hairline, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.ink },
  fillDone: { backgroundColor: colors.success },
  body: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: { width: 72, gap: spacing.xs },
  swatchPhoto: { width: 72, height: 90, borderRadius: radii.sm },
  swatchLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: colors.hairline },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  optionalChip: {
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.pill,
    borderWidth: 1, borderColor: colors.hairline, borderStyle: 'dashed',
  },
  more: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
  menuItem: { paddingVertical: spacing.sm },
  missing: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs },
  missingChip: {
    paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.pill,
    backgroundColor: '#FFF6E0',
  },
  ready: { paddingHorizontal: spacing.xs },
  blocked: { padding: spacing.sm, borderRadius: radii.sm, backgroundColor: '#FFF6E0' },
});
