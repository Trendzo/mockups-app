import React from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheet, AppText, Icon, PressableScale, SheetSurface } from '../../components';
import type { ProductChatMockupJob } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { SheetHeader, sheetStyle } from './SheetHeader';
import { TaskTray } from './TaskTray';

type Mode = 'without_model' | 'with_model';

const STYLES: Array<{ key: string; mode: Mode; gender?: 'her' | 'him'; icon: string; title: string; hint: string }> = [
  { key: 'shots', mode: 'without_model', icon: 'cube-outline', title: 'Product shots', hint: 'Clean studio photos of the item alone' },
  { key: 'her', mode: 'with_model', gender: 'her', icon: 'woman-outline', title: 'On a female model', hint: 'Worn by a model' },
  { key: 'him', mode: 'with_model', gender: 'him', icon: 'man-outline', title: 'On a male model', hint: 'Worn by a model' },
];

/**
 * The studio-photo control, opened from the header button: pick a style when nothing is running,
 * otherwise the job's progress / stalled / failed / ready state. Work runs in the background, so
 * the retailer can close this and keep going.
 */
export function StudioSheet({ visible, onClose, job, selected, busy, onGenerate, onToggle, onAdopt, onDiscard, onRetry }: {
  visible: boolean;
  onClose: () => void;
  job: ProductChatMockupJob | null;
  selected: string[];
  busy: 'adopting' | 'discarding' | 'other' | null;
  onGenerate: (mode: Mode, modelGender?: 'her' | 'him') => void;
  onToggle: (url: string) => void;
  onAdopt: () => void;
  onDiscard: () => void;
  onRetry: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <SheetSurface style={sheetStyle}>
        <SheetHeader title="Studio photos"
          subtitle={job ? 'Made in the background from your first photo.' : 'Optional. Made in the background from your first photo, so you can keep going.'} />
        {job ? (
          <TaskTray bare job={job} selected={selected} busy={busy} onToggle={onToggle} onAdopt={onAdopt}
            onDiscard={onDiscard} onRetry={onRetry} />
        ) : (
          <View style={styles.list}>
            {STYLES.map(option => (
              <PressableScale key={option.key} style={styles.option} accessibilityRole="button"
                disabled={!!busy}
                onPress={() => { onClose(); onGenerate(option.mode, option.gender); }}>
                <View style={styles.optionIcon}><Icon name={option.icon} size={22} color={colors.ink} /></View>
                <View style={styles.flex}>
                  <AppText variant="bodyMedium" color={colors.ink}>{option.title}</AppText>
                  <AppText variant="meta" color={colors.meta}>{option.hint}</AppText>
                </View>
                <Icon name="chevron-forward" size={18} color={colors.meta} />
              </PressableScale>
            ))}
          </View>
        )}
      </SheetSurface>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.canvas },
  optionIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
