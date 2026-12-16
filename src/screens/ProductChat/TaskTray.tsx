import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, PressableScale, PrimaryButton } from '../../components';
import type { ProductChatMockupJob } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { Photo } from './Photo';

export const clock = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** Seconds since the job was created, ticking once a second while it is unfinished. */
export function useElapsed(job: ProductChatMockupJob | null): number | null {
  const start = job?.createdAt ? Date.parse(job.createdAt) : NaN;
  const live = job?.status === 'queued' || job?.status === 'processing';
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!live || Number.isNaN(start)) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live, start]);
  return live && !Number.isNaN(start) ? now - start : null;
}

/**
 * Background work, kept apart from the conversation: the studio-photo job with its real state.
 * A job nothing is working on says so, and offers a way out, instead of spinning forever.
 */
export function TaskTray({ job, selected, busy, onToggle, onAdopt, onDiscard, onRetry, bare = false }: {
  /** Drop the white card (the caller already sits on a sheet). */
  bare?: boolean;
  job: ProductChatMockupJob;
  selected: string[];
  busy: 'adopting' | 'discarding' | 'other' | null;
  onToggle: (url: string) => void;
  onAdopt: () => void;
  onDiscard: () => void;
  onRetry: () => void;
}) {
  const elapsed = useElapsed(job);
  const [keepWaiting, setKeepWaiting] = useState(false);
  useEffect(() => { setKeepWaiting(false); }, [job.id, job.status]);
  const live = job.status === 'queued' || job.status === 'processing';
  const stalled = live && !!job.stalled && !keepWaiting;
  return (
    <View style={bare ? styles.bare : styles.card}>
      <View style={styles.titleRow}>
        <AppText variant="bodyMedium" color={colors.ink}>{bare ? 'Progress' : 'Studio photos'}</AppText>
        {elapsed !== null ? <AppText variant="meta" color={colors.meta}>{clock(elapsed)}</AppText> : null}
      </View>

      {live && !stalled ? (
        <View style={styles.progress}>
          <ActivityIndicator color={colors.ink} />
          <AppText variant="body" color={colors.meta}>
            {job.status === 'queued' ? 'In line to start. You can keep going.' : 'Making your photos. You can keep going.'}
          </AppText>
        </View>
      ) : null}

      {stalled ? (
        <View style={styles.warn}>
          <AppText variant="bodyMedium" color="#5E4306">This is taking longer than usual</AppText>
          <AppText variant="body" color="#5E4306">
            Nothing has picked it up yet. Your product is safe, but you cannot publish until this is finished or cancelled.
          </AppText>
          <View style={styles.actions}>
            <PrimaryButton label="Keep waiting" tone="surface" fullWidth={false} onPress={() => setKeepWaiting(true)} />
            <PrimaryButton label="Cancel" tone="ghost" fullWidth={false} onPress={onDiscard} loading={busy === 'discarding'} />
          </View>
        </View>
      ) : null}

      {job.status === 'failed' ? (
        <View style={styles.fail}>
          <AppText variant="bodyMedium" color="#7A1F1F">Studio photos could not be made</AppText>
          <AppText variant="body" color="#7A1F1F">Your product is safe. Try again, or leave it and publish without them.</AppText>
          <View style={styles.actions}>
            <PrimaryButton label="Try again" tone="surface" fullWidth={false} onPress={onRetry} disabled={!!busy} />
            <PrimaryButton label="Dismiss" tone="ghost" fullWidth={false} onPress={onDiscard} loading={busy === 'discarding'} />
          </View>
        </View>
      ) : null}

      {job.status === 'ready' ? (
        <>
          <AppText variant="body" color={colors.meta}>Tap the ones you want on your product.</AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {job.outputUrls.map(url => (
              <PressableScale key={url} onPress={() => onToggle(url)}
                style={[styles.tile, selected.includes(url) && styles.tileOn]}
                accessibilityRole="checkbox" accessibilityState={{ checked: selected.includes(url) }}>
                <Photo url={url} style={styles.image} label="Studio photo" />
                <AppText variant="meta" color={colors.ink}>{selected.includes(url) ? 'Selected' : 'Tap to select'}</AppText>
              </PressableScale>
            ))}
          </ScrollView>
          <PrimaryButton label={`Add ${selected.length} selected photo${selected.length === 1 ? '' : 's'}`}
            onPress={onAdopt} disabled={!selected.length || !!busy} loading={busy === 'adopting'} />
          <PrimaryButton label="Discard" tone="ghost" onPress={onDiscard} loading={busy === 'discarding'} />
        </>
      ) : null}

      {live && !stalled ? (
        <PressableScale onPress={onDiscard} style={styles.cancel} accessibilityRole="button">
          <AppText variant="meta" color={colors.meta}>Cancel</AppText>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  bare: { gap: spacing.sm },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  warn: { padding: spacing.md, borderRadius: radii.sm, backgroundColor: '#FFF6E0', gap: spacing.xs },
  fail: { padding: spacing.md, borderRadius: radii.sm, backgroundColor: '#FDECEC', gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
  cancel: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
  row: { gap: spacing.sm, paddingVertical: spacing.xs },
  tile: { width: 112, padding: spacing.xs, borderRadius: radii.sm, borderWidth: 2, borderColor: colors.hairline, gap: spacing.xs },
  tileOn: { borderColor: colors.ink },
  image: { width: 100, height: 132, borderRadius: radii.sm },
});
