import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BottomSheet, Icon, PressableScale, PrimaryButton, SheetSurface } from '../../components';
import { colors, radii, spacing } from '../../theme/theme';
import { Photo } from './Photo';
import { SheetHeader, sheetStyle } from './SheetHeader';

/** Pick which of the product's photos show this colour. */
export function ColorPhotosSheet({ colorName, gallery, selected, onToggle, onClose }: {
  colorName: string | null;
  gallery: string[];
  selected: string[];
  onToggle: (url: string) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet visible={!!colorName} onClose={onClose}>
      <SheetSurface style={sheetStyle}>
        <SheetHeader title={`Photos of ${colorName ?? ''}`} />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.grid}>
          {gallery.map(url => {
            const on = selected.includes(url);
            return (
              <PressableScale key={url} onPress={() => onToggle(url)} accessibilityRole="button"
                accessibilityState={{ selected: on }} accessibilityLabel={on ? 'Remove this photo' : 'Use this photo'}>
                <Photo url={url} style={[styles.photo, on && styles.photoOn]} />
                {on ? <View style={styles.tick}><Icon name="checkmark" size={14} color={colors.accentInk} /></View> : null}
              </PressableScale>
            );
          })}
        </ScrollView>
        <PrimaryButton label="Done" onPress={onClose} />
      </SheetSurface>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 360 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: 92, height: 116, borderRadius: radii.sm, borderWidth: 2, borderColor: 'transparent' },
  photoOn: { borderColor: colors.ink },
  tick: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
});
