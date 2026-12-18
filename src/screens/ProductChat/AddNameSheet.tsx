import React, { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText, BottomSheet, PressableScale, PrimaryButton, SheetSurface } from '../../components';
import { colors, fonts, radii, spacing } from '../../theme/theme';
import { SheetHeader, sheetStyle } from './SheetHeader';

export type Suggestion = { name: string; hex?: string };

/** One tap on a suggestion adds it; anything else is typed. Used for colours and for custom sizes. */
export function AddNameSheet({ visible, title, placeholder, suggestions, taken, onAdd, onClose }: {
  visible: boolean;
  title: string;
  placeholder: string;
  suggestions: Suggestion[];
  /** Names already on the product (greyed out, not offered twice). */
  taken: string[];
  onAdd: (name: string, hex?: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  useEffect(() => { if (visible) setText(''); }, [visible]);
  const has = (name: string) => taken.some(t => t.toLowerCase() === name.toLowerCase());
  const typed = text.trim();
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <SheetSurface style={sheetStyle}>
        <SheetHeader title={title} />
        {suggestions.length ? (
          <View style={styles.grid}>
            {suggestions.map(s => (
              <PressableScale key={s.name} disabled={has(s.name)} accessibilityRole="button"
                accessibilityLabel={`Add ${s.name}`} onPress={() => { onAdd(s.name, s.hex); onClose(); }}
                style={[styles.option, has(s.name) && styles.optionTaken]}>
                {s.hex ? <View style={[styles.dot, { backgroundColor: s.hex }]} /> : null}
                <AppText variant="meta" color={colors.ink}>{s.name}</AppText>
              </PressableScale>
            ))}
          </View>
        ) : null}
        <TextInput value={text} onChangeText={setText} placeholder={placeholder} placeholderTextColor={colors.inkMuted}
          style={styles.input} maxLength={40} autoCapitalize="words" returnKeyType="done"
          onSubmitEditing={() => { if (typed && !has(typed)) { onAdd(typed); onClose(); } }}
          accessibilityLabel={placeholder} />
        <PrimaryButton label={typed ? `Add ${typed}` : 'Add'} disabled={!typed || has(typed)}
          onPress={() => { onAdd(typed); onClose(); }} />
      </SheetSurface>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 40,
    paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.canvas,
  },
  optionTaken: { opacity: 0.35 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: colors.hairline },
  input: {
    minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radii.sm, backgroundColor: colors.canvas,
    color: colors.ink, fontFamily: fonts.medium, fontSize: 16,
  },
});
