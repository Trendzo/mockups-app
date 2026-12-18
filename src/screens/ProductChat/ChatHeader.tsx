import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText, BackButton, Icon, PressableScale } from '../../components';
import type { ProductChatMockupJob } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { clock, useElapsed } from './TaskTray';

type StudioState = 'idle' | 'working' | 'stalled' | 'failed' | 'ready';

export function studioState(job: ProductChatMockupJob | null): StudioState {
  if (!job) return 'idle';
  if (job.status === 'failed') return 'failed';
  if (job.status === 'ready') return 'ready';
  if (job.status === 'queued' || job.status === 'processing') return job.stalled ? 'stalled' : 'working';
  return 'idle';
}

function RoundButton({ children, onPress, label, tint }: {
  children: React.ReactNode; onPress: () => void; label: string; tint?: string | undefined;
}) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.round, tint ? { backgroundColor: tint } : null]}>
      {children}
    </PressableScale>
  );
}

/**
 * The studio-photos control: a header button whose icon is the job's live state, so the retailer
 * sees progress without a card taking space in the conversation.
 */
function StudioButton({ job, onPress }: { job: ProductChatMockupJob | null; onPress: () => void }) {
  const state = studioState(job);
  const elapsed = useElapsed(job);
  if (state === 'working') {
    return (
      <PressableScale onPress={onPress} accessibilityRole="button"
        accessibilityLabel="Studio photos are being made" style={styles.pill}>
        <ActivityIndicator size="small" color={colors.ink} />
        <AppText variant="meta" color={colors.ink}>{elapsed !== null ? clock(elapsed) : '…'}</AppText>
      </PressableScale>
    );
  }
  if (state === 'idle') {
    return (
      <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel="Make studio photos" style={styles.pill}>
        <Icon name="sparkles-outline" size={18} color={colors.ink} />
        <AppText variant="meta" color={colors.ink}>Studio photos</AppText>
      </PressableScale>
    );
  }
  const map = {
    stalled: { icon: 'time-outline', tint: '#FFF6E0', color: '#5E4306', label: 'Studio photos are taking longer than usual' },
    failed: { icon: 'alert-circle-outline', tint: '#FDECEC', color: '#7A1F1F', label: 'Studio photos could not be made' },
    ready: { icon: 'checkmark', tint: colors.success, color: colors.accentInk, label: 'Studio photos are ready' },
  } as const;
  const m = map[state as Exclude<StudioState, 'working' | 'idle'>];
  return (
    <RoundButton onPress={onPress} label={m.label} tint={m.tint}>
      <Icon name={m.icon} size={20} color={m.color} />
    </RoundButton>
  );
}

/** One compact row: back, title, studio-photo status, and the products list (where "new product" lives). */
export function ChatHeader({ title, subtitle, job, showStudio, onBack, onStudio, onProducts }: {
  title: string;
  subtitle: string;
  job: ProductChatMockupJob | null;
  showStudio: boolean;
  onBack: () => void;
  onStudio: () => void;
  onProducts: () => void;
}) {
  return (
    <View style={styles.row}>
      <BackButton onPress={onBack} />
      <View style={styles.title}>
        <AppText variant="sectionLabel" color={colors.meta} numberOfLines={1}>{subtitle}</AppText>
        <AppText variant="cardTitle" color={colors.ink} numberOfLines={1}>{title}</AppText>
      </View>
      {showStudio ? <StudioButton job={job} onPress={onStudio} /> : null}
      <RoundButton onPress={onProducts} label="Your products">
        <Icon name="albums-outline" size={20} color={colors.ink} />
      </RoundButton>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm,
  },
  title: { flex: 1, paddingHorizontal: spacing.xs },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pill: {
    height: 40, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.surface,
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
  },
});
