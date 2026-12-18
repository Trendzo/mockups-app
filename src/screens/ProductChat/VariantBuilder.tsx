import React, { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText, Chip, PressableScale, PrimaryButton } from '../../components';
import { Icon } from '../../components';
import type { GridSpec, ProductChatAction } from '../../api/catalogManagement';
import { colors, fonts, radii, spacing } from '../../theme/theme';
import { AddNameSheet } from './AddNameSheet';
import { CellSheet, type CellScope } from './CellSheet';
import { ColorPhotosSheet } from './ColorPhotosSheet';
import { Photo } from './Photo';
import {
  FALLBACK_SIZES, PALETTE, cellKey, cellList, initialState, money, priceOf, setCells, stockOf, summaryLabel,
  toAction, totals, withAll, type BuilderState,
} from './variantsModel';

const MAX_COLORS = 12;

/**
 * Colours, sizes, price and stock in one card. Everything is visible at once: add colours and sizes
 * with taps, type one price and one stock for everything, then fix any single cell by tapping it.
 * No colours picked means one plain product.
 */
export function VariantBuilder({ grid, disabled, onSubmit }: {
  grid: GridSpec;
  disabled: boolean;
  onSubmit: (action: Extract<ProductChatAction, { type: 'variants' }>, label: string) => void;
}) {
  const [state, setState] = useState<BuilderState>(() => initialState(grid));
  const [addColor, setAddColor] = useState(false);
  const [addSize, setAddSize] = useState(false);
  const [photosFor, setPhotosFor] = useState<string | null>(null);
  const [cell, setCell] = useState<{ color: string; size: string } | null>(null);
  const options = useMemo(() => {
    const base = grid.sizeOptions.length ? grid.sizeOptions : FALLBACK_SIZES;
    return [...base, ...state.sizes.filter(s => !base.includes(s))];
  }, [grid.sizeOptions, state.sizes]);
  const sum = totals(state);
  const action = toAction(state);
  const cells = cellList(state);
  const hasColors = state.colors.length > 0;

  const toggleSize = (size: string) => setState(s => ({
    ...s, sizes: s.sizes.includes(size) ? s.sizes.filter(x => x !== size) : options.filter(o => o === size || s.sizes.includes(o)),
  }));
  const addColorNamed = (name: string, hex?: string) => setState(s => s.colors.length >= MAX_COLORS ? s : ({
    ...s, colors: [...s.colors, { name, hex: hex ?? null, photos: [] }],
  }));
  const removeColor = (name: string) => setState(s => ({ ...s, colors: s.colors.filter(c => c.name !== name) }));
  const togglePhoto = (url: string) => setState(s => ({
    ...s, colors: s.colors.map(c => c.name !== photosFor ? c : ({
      ...c, photos: c.photos.includes(url) ? c.photos.filter(p => p !== url) : [...c.photos, url],
    })),
  }));
  const saveCell = (value: { price: string; stock: string }, scope: CellScope) => {
    if (!cell) return;
    const where = scope === 'cell' ? cell : scope === 'color' ? { color: cell.color }
      : scope === 'size' ? { size: cell.size } : {};
    setState(s => setCells(s, where, value));
  };

  const save = () => {
    if (!action) return;
    const list = state.colors.map(c => c.name).join(', ');
    onSubmit(action, `${list ? `${list} · ` : ''}${summaryLabel(state)}`);
  };

  const photosColor = state.colors.find(c => c.name === photosFor) ?? null;
  return (
    <View style={[styles.card, disabled && styles.disabled]}>
      <AppText variant="bodyMedium" color={colors.ink}>Colours</AppText>
      <View style={styles.chips}>
        {state.colors.map(c => (
          <View key={c.name} style={styles.colorChip}>
            <View style={[styles.dot, { backgroundColor: c.hex ?? colors.cardGray }]} />
            <AppText variant="meta" color={colors.ink}>{c.name}</AppText>
            <PressableScale onPress={() => removeColor(c.name)} accessibilityRole="button" hitSlop={8}
              accessibilityLabel={`Remove ${c.name}`}>
              <Icon name="close" size={14} color={colors.meta} />
            </PressableScale>
          </View>
        ))}
        {state.colors.length < MAX_COLORS ? (
          <PressableScale onPress={() => setAddColor(true)} style={styles.addChip} accessibilityRole="button"
            accessibilityLabel="Add a colour">
            <Icon name="add" size={16} color={colors.ink} />
            <AppText variant="meta" color={colors.ink}>{hasColors ? 'Colour' : 'Add a colour'}</AppText>
          </PressableScale>
        ) : null}
      </View>

      <AppText variant="bodyMedium" color={colors.ink}>Sizes</AppText>
      <View style={styles.chips}>
        {options.map(size => <Chip key={size} label={size} selected={state.sizes.includes(size)} onPress={() => toggleSize(size)} />)}
        <PressableScale onPress={() => setAddSize(true)} style={styles.addChip} accessibilityRole="button" accessibilityLabel="Add another size">
          <Icon name="add" size={16} color={colors.ink} />
          <AppText variant="meta" color={colors.ink}>Size</AppText>
        </PressableScale>
        <Chip label="One size" selected={state.sizes.length === 0} onPress={() => setState(s => ({ ...s, sizes: [] }))} />
      </View>

      <View style={styles.triple}>
        <View style={styles.field}>
          <AppText variant="meta" color={colors.meta}>Price for all ₹</AppText>
          <TextInput value={state.priceAll} onChangeText={t => setState(s => withAll(s, { priceAll: t.replace(/[^0-9.]/g, '') }))}
            keyboardType="decimal-pad" placeholder="899" placeholderTextColor={colors.inkMuted} style={styles.input}
            accessibilityLabel="Selling price for everything, in rupees" />
        </View>
        <View style={styles.field}>
          <AppText variant="meta" color={colors.meta}>Stock for all</AppText>
          <TextInput value={state.stockAll} onChangeText={t => setState(s => withAll(s, { stockAll: t.replace(/[^0-9]/g, '') }))}
            keyboardType="number-pad" placeholder="10" placeholderTextColor={colors.inkMuted} style={styles.input}
            accessibilityLabel="Stock for every variant" />
        </View>
        <View style={styles.field}>
          <AppText variant="meta" color={colors.meta}>MRP ₹</AppText>
          <TextInput value={state.mrpAll} onChangeText={t => setState(s => withAll(s, { mrpAll: t.replace(/[^0-9.]/g, '') }))}
            keyboardType="decimal-pad" placeholder="Optional" placeholderTextColor={colors.inkMuted} style={styles.input}
            accessibilityLabel="MRP in rupees, optional" />
        </View>
      </View>

      {cells.length > 1 || hasColors ? (
        <View style={styles.blocks}>
          {(hasColors ? state.colors : [null]).map(color => {
            const name = color?.name ?? '';
            return (
              <View key={name || 'one'} style={styles.block}>
                {color ? (
                  <PressableScale onPress={() => setPhotosFor(color.name)} style={styles.blockHead} accessibilityRole="button"
                    accessibilityLabel={`Choose photos of ${color.name}`}>
                    {color.photos[0] ? <Photo url={color.photos[0]} style={styles.thumb} /> : (
                      <View style={[styles.thumb, styles.thumbEmpty]}><Icon name="image-outline" size={16} color={colors.meta} /></View>
                    )}
                    <AppText variant="bodyMedium" color={colors.ink} style={styles.flex} numberOfLines={1}>{color.name}</AppText>
                    <AppText variant="meta" color={colors.meta}>
                      {color.photos.length ? `${color.photos.length} photo${color.photos.length === 1 ? '' : 's'}` : 'Add photos'}
                    </AppText>
                  </PressableScale>
                ) : null}
                <View style={styles.cells}>
                  {(state.sizes.length ? state.sizes : ['']).map(size => {
                    const edited = !!state.overrides[cellKey(name, size)];
                    const price = priceOf(state, name, size);
                    return (
                      <PressableScale key={size || 'one'} onPress={() => setCell({ color: name, size })} accessibilityRole="button"
                        accessibilityLabel={`${[name, size].filter(Boolean).join(' ') || 'Product'}: price ${price}, stock ${stockOf(state, name, size)}. Edit`}
                        style={[styles.cell, edited && styles.cellEdited]}>
                        {size ? <AppText variant="meta" color={colors.meta}>{size}</AppText> : null}
                        <AppText variant="bodyMedium" color={money(price) > 0 ? colors.ink : colors.danger}>
                          {money(price) > 0 ? `₹${money(price)}` : '₹ –'}
                        </AppText>
                        <AppText variant="meta" color={colors.meta}>{stockOf(state, name, size) || 0} pcs</AppText>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.footer}>
        <AppText variant="meta" color={colors.meta}>{summaryLabel(state)}</AppText>
        {sum.unpriced > 0 ? <AppText variant="meta" color={colors.meta}>Enter a price to continue</AppText> : null}
      </View>
      <PrimaryButton label="Save" onPress={save} disabled={!action || disabled} />

      <AddNameSheet visible={addColor} title="Add a colour" placeholder="Or type a colour name" suggestions={PALETTE}
        taken={state.colors.map(c => c.name)} onAdd={addColorNamed} onClose={() => setAddColor(false)} />
      <AddNameSheet visible={addSize} title="Add a size" placeholder="e.g. 38, Free size, 3-4 yrs" suggestions={[]}
        taken={options} onAdd={name => setState(s => ({ ...s, sizes: [...s.sizes, name] }))} onClose={() => setAddSize(false)} />
      <ColorPhotosSheet colorName={photosFor} gallery={grid.galleryUrls} selected={photosColor?.photos ?? []}
        onToggle={togglePhoto} onClose={() => setPhotosFor(null)} />
      <CellSheet target={cell} price={cell ? priceOf(state, cell.color, cell.size) : ''}
        stock={cell ? stockOf(state, cell.color, cell.size) : ''} onSave={saveCell} onClose={() => setCell(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { padding: spacing.md, borderRadius: radii.card, backgroundColor: colors.surface, gap: spacing.sm },
  disabled: { opacity: 0.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  colorChip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 36, paddingHorizontal: spacing.md,
    borderRadius: radii.pill, backgroundColor: colors.canvas,
  },
  addChip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 36, paddingHorizontal: spacing.md,
    borderRadius: radii.pill, borderWidth: 1, borderColor: colors.hairline, borderStyle: 'dashed',
  },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: colors.hairline },
  triple: { flexDirection: 'row', gap: spacing.sm },
  field: { flex: 1, gap: spacing.xs },
  input: {
    minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radii.sm, backgroundColor: colors.canvas,
    color: colors.ink, fontFamily: fonts.medium, fontSize: 16,
  },
  blocks: { gap: spacing.sm },
  block: { padding: spacing.sm, borderRadius: radii.sm, backgroundColor: colors.canvas, gap: spacing.sm },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  thumb: { width: 32, height: 40, borderRadius: radii.sm },
  thumbEmpty: { backgroundColor: colors.hairline, alignItems: 'center', justifyContent: 'center' },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: {
    minWidth: 72, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radii.sm,
    backgroundColor: colors.surface, alignItems: 'center', borderWidth: 1, borderColor: 'transparent',
  },
  cellEdited: { borderColor: colors.ink },
  footer: { flexDirection: 'row', justifyContent: 'space-between' },
});
