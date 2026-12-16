import React, { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText, Chip, PressableScale, PrimaryButton } from '../../components';
import type { GridSpec, ProductChatAction } from '../../api/catalogManagement';
import { colors, fonts, radii, spacing } from '../../theme/theme';

const FALLBACK_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const DEFAULT_STOCK = 10;
const wholeNumber = (text: string) => { const n = Number(text.replace(/[^0-9]/g, '')); return Number.isFinite(n) ? n : 0; };

/**
 * Sizes, price and stock in one card: the three things a photo cannot show. Pick sizes, type one
 * price, give one stock number for everything (or open the table to set each cell), and save.
 */
export function VariantGrid({ grid, disabled, onSubmit }: {
  grid: GridSpec;
  disabled: boolean;
  onSubmit: (action: Extract<ProductChatAction, { type: 'grid' }>, label: string) => void;
}) {
  const colorNames = grid.colors.length ? grid.colors.map(c => c.name) : [''];
  const options = grid.sizeOptions.length ? grid.sizeOptions : FALLBACK_SIZES;
  const [sizes, setSizes] = useState<string[]>(grid.selectedSizes);
  const [price, setPrice] = useState(grid.priceRupees ? String(grid.priceRupees) : '');
  const [mrp, setMrp] = useState(grid.mrpRupees ? String(grid.mrpRupees) : '');
  const [allStock, setAllStock] = useState(String(DEFAULT_STOCK));
  const [detail, setDetail] = useState(false);
  // Only the cells the retailer touched; every other cell follows "same for all".
  const [cells, setCells] = useState<Record<string, string>>({});
  const cellKey = (color: string, size: string) => `${color}\u0000${size}`;
  const sizeList = sizes.length ? sizes : [''];

  const stockOf = (color: string, size: string) =>
    cells[cellKey(color, size)] ?? (grid.stock[color]?.[size] !== undefined ? String(grid.stock[color]![size]) : allStock);
  const total = useMemo(
    () => colorNames.reduce((sum, c) => sum + sizeList.reduce((s, z) => s + wholeNumber(stockOf(c, z)), 0), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [colorNames.join('|'), sizeList.join('|'), cells, allStock, grid.stock],
  );
  const priceValue = Number(price);
  const canSave = priceValue > 0 && !disabled;

  const toggleSize = (size: string) => setSizes(current =>
    current.includes(size) ? current.filter(s => s !== size) : [...current, size]);

  const save = () => {
    const perCell = detail || Object.keys(cells).length > 0;
    const stock: Extract<ProductChatAction, { type: 'grid' }>['stock'] = perCell
      ? Object.fromEntries(colorNames.map(c => [c, Object.fromEntries(sizeList.map(z => [z, wholeNumber(stockOf(c, z))]))]))
      : wholeNumber(allStock);
    const mrpValue = Number(mrp);
    onSubmit({
      type: 'grid', sizes, priceRupees: priceValue, ...(mrpValue > 0 && { mrpRupees: mrpValue }), stock,
    }, `${sizes.length ? sizes.join(', ') : 'One size'} · ₹${priceValue} · ${total} in stock`);
  };

  return (
    <View style={[styles.card, disabled && styles.disabled]}>
      <AppText variant="bodyMedium" color={colors.ink}>Sizes</AppText>
      <View style={styles.chips}>
        {options.map(size => <Chip key={size} label={size} selected={sizes.includes(size)} onPress={() => toggleSize(size)} />)}
        <Chip label="One size" selected={sizes.length === 0} onPress={() => setSizes([])} />
      </View>

      <View style={styles.pair}>
        <View style={styles.field}>
          <AppText variant="meta" color={colors.meta}>Selling price ₹</AppText>
          <TextInput value={price} onChangeText={t => setPrice(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad"
            placeholder="899" placeholderTextColor={colors.inkMuted} style={styles.input} accessibilityLabel="Selling price in rupees" />
        </View>
        <View style={styles.field}>
          <AppText variant="meta" color={colors.meta}>MRP ₹ (optional)</AppText>
          <TextInput value={mrp} onChangeText={t => setMrp(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad"
            placeholder="1199" placeholderTextColor={colors.inkMuted} style={styles.input} accessibilityLabel="MRP in rupees" />
        </View>
      </View>

      <View style={styles.field}>
        <AppText variant="meta" color={colors.meta}>Stock for each colour and size</AppText>
        <View style={styles.stepper}>
          <PressableScale style={styles.step} onPress={() => setAllStock(String(Math.max(0, wholeNumber(allStock) - 1)))}
            accessibilityLabel="Less stock"><AppText variant="bodyMedium" color={colors.ink}>−</AppText></PressableScale>
          <TextInput value={allStock} onChangeText={t => setAllStock(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad"
            style={[styles.input, styles.stockInput]} accessibilityLabel="Stock for every colour and size" />
          <PressableScale style={styles.step} onPress={() => setAllStock(String(wholeNumber(allStock) + 1))}
            accessibilityLabel="More stock"><AppText variant="bodyMedium" color={colors.ink}>+</AppText></PressableScale>
          <AppText variant="meta" color={colors.meta}>{total} in total</AppText>
        </View>
      </View>

      {colorNames.length * sizeList.length > 1 ? (
        <PressableScale onPress={() => setDetail(v => !v)} style={styles.link} accessibilityRole="button">
          <AppText variant="meta" color={colors.ink}>{detail ? 'Hide the table' : 'Set each colour and size separately'}</AppText>
        </PressableScale>
      ) : null}
      {detail ? (
        <View style={styles.table}>
          {colorNames.map(color => (
            <View key={color || 'one'} style={styles.tableRow}>
              {color ? <AppText variant="meta" color={colors.ink} style={styles.colorName} numberOfLines={1}>{color}</AppText> : null}
              {sizeList.map(size => (
                <View key={size || 'one'} style={styles.cell}>
                  {size ? <AppText variant="meta" color={colors.meta}>{size}</AppText> : null}
                  <TextInput value={stockOf(color, size)} keyboardType="number-pad" style={[styles.input, styles.cellInput]}
                    onChangeText={t => setCells(current => ({ ...current, [cellKey(color, size)]: t.replace(/[^0-9]/g, '') }))}
                    accessibilityLabel={`Stock ${color} ${size}`.trim()} />
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : null}

      <PrimaryButton label="Save sizes, price and stock" onPress={save} disabled={!canSave} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  disabled: { opacity: 0.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm },
  field: { flex: 1, gap: spacing.xs },
  input: {
    minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radii.sm, backgroundColor: colors.canvas,
    color: colors.ink, fontFamily: fonts.medium, fontSize: 16,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  step: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' },
  stockInput: { width: 72, textAlign: 'center', paddingHorizontal: 0 },
  link: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
  table: { gap: spacing.sm },
  tableRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: spacing.sm },
  colorName: { width: 72 },
  cell: { width: 56, gap: 2, alignItems: 'center' },
  cellInput: { width: 56, paddingHorizontal: 0, textAlign: 'center', minHeight: 40 },
});
