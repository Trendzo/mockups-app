import React from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Banner, PressableScale, PrimaryButton } from '../../components';
import type { ProductChatMockupJob } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';

/** The generated-mockups card: progress while it runs, then pick which images to add. */
export function MockupPanel({ job, selected, busy, onToggle, onAdopt, onDiscard }: {
  job: ProductChatMockupJob;
  selected: string[];
  busy: 'adopting' | 'discarding' | 'other' | null;
  onToggle: (url: string) => void;
  onAdopt: () => void;
  onDiscard: () => void;
}) {
  return (
    <View style={styles.card}>
      <AppText variant="bodyMedium" color={colors.ink}>Generated mockups</AppText>
      {job.status === 'queued' || job.status === 'processing' ? (
        <View style={styles.progress}>
          <ActivityIndicator color={colors.ink} />
          <AppText variant="body" color={colors.meta}>
            {job.status === 'queued' ? 'Waiting to start. You can keep chatting.' : 'Generating images. You can keep chatting.'}
          </AppText>
        </View>
      ) : null}
      {job.status === 'failed' ? (
        <Banner tone="danger" title="Mockups could not be generated"
          message="Your product draft is safe. Discard this attempt and try again." />
      ) : null}
      {job.status === 'ready' ? (
        <>
          <AppText variant="body" color={colors.meta}>Choose the images you want to add to your product.</AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {job.outputUrls.map(url => (
              <PressableScale key={url} onPress={() => onToggle(url)}
                style={[styles.tile, selected.includes(url) && styles.tileOn]}
                accessibilityRole="checkbox" accessibilityState={{ checked: selected.includes(url) }}>
                <Image source={{ uri: url }} style={styles.image} resizeMode="cover" />
                <AppText variant="meta" color={colors.ink}>{selected.includes(url) ? 'Selected' : 'Tap to select'}</AppText>
              </PressableScale>
            ))}
          </ScrollView>
          <PrimaryButton label={`Add ${selected.length} selected photo${selected.length === 1 ? '' : 's'}`}
            onPress={onAdopt} disabled={!selected.length || !!busy} loading={busy === 'adopting'} />
        </>
      ) : null}
      {job.status !== 'processing' ? (
        <PrimaryButton label={job.status === 'queued' ? 'Cancel generation' : 'Discard mockups'}
          tone="ghost" onPress={onDiscard} loading={busy === 'discarding'} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  row: { gap: spacing.sm, paddingVertical: spacing.xs },
  tile: { width: 112, padding: spacing.xs, borderRadius: radii.sm, borderWidth: 2, borderColor: colors.hairline, gap: spacing.xs },
  tileOn: { borderColor: colors.ink },
  image: { width: 100, height: 132, borderRadius: radii.sm },
});
