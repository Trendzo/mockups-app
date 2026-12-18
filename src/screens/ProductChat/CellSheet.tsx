import React, { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText, BottomSheet, PressableScale, PrimaryButton, SheetSurface } from '../../components';
import { colors, fonts, radii, spacing } from '../../theme/theme';
import { SheetHeader, sheetStyle } from './SheetHeader';

export type CellScope = 'cell' | 'color' | 'size' | 'all';

/** Price and stock for one colour × size, with a choice of how widely to apply them. */
export function CellSheet({ target, price, stock, onSave, onClose }: {
  target: { color: string; size: string } | null;
  price: string;
  stock: string;
  onSave: (value: { price: string; stock: string }, scope: CellScope) => void;
  onClose: () => void;
}) {
  const [p, setP] = useState(price);
  const [s, setS] = useState(stock);
  const [scope, setScope] = useState<CellScope>('cell');
  useEffect(() => { if (target) { setP(price); setS(stock); setScope('cell'); } }, [target, price, stock]);
  const title = target ? [target.color, target.size].filter(Boolean).join(' · ') || 'This product' : '';
  const scopes: Array<{ key: CellScope; label: string }> = [
    { key: 'cell', label: 'Only this' },
    ...(target?.color ? [{ key: 'color' as const, label: `All ${target.color}` }] : []),
    ...(target?.size ? [{ key: 'size' as const, label: `All ${target.size}` }] : []),
    { key: 'all', label: 'Everything' },
  ];
  return (
    <BottomSheet visible={!!target} onClose={onClose}>
      <SheetSurface style={sheetStyle}>
        <SheetHeader title={title} />
        <View style={styles.pair}>
          <View style={styles.field}>
            <AppText variant="meta" color={colors.meta}>Price ₹</AppText>
            <TextInput value={p} onChangeText={t => setP(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad"
              style={styles.input} accessibilityLabel="Price in rupees" />
          </View>
          <View style={styles.field}>
            <AppText variant="meta" color={colors.meta}>Stock</AppText>
            <TextInput value={s} onChangeText={t => setS(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad"
              style={styles.input} accessibilityLabel="Stock" />
          </View>
        </View>
        <View style={styles.scopes}>
          {scopes.map(option => (
            <PressableScale key={option.key} onPress={() => setScope(option.key)} accessibilityRole="button"
              style={[styles.scope, scope === option.key && styles.scopeOn]}>
              <AppText variant="meta" color={scope === option.key ? colors.accentInk : colors.ink}>{option.label}</AppText>
            </PressableScale>
          ))}
        </View>
        <PrimaryButton label="Done" disabled={!(Number(p) > 0)} onPress={() => { onSave({ price: p, stock: s || '0' }, scope); onClose(); }} />
      </SheetSurface>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: spacing.sm },
  field: { flex: 1, gap: spacing.xs },
  input: {
    minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radii.sm, backgroundColor: colors.canvas,
    color: colors.ink, fontFamily: fonts.medium, fontSize: 18,
  },
  scopes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  scope: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.canvas, justifyContent: 'center' },
  scopeOn: { backgroundColor: colors.ink },
});
