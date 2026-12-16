import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, TextInput, View } from 'react-native';
import { AppText, BottomSheet, PressableScale, SheetSurface } from '../../components';
import { getCatalogBrands, getCatalogCategories } from '../../api/catalogManagement';
import { errorMessage } from '../../api/request';
import { colors, radii, spacing } from '../../theme/theme';

type Row = { id: string; label: string; sub: string };

/**
 * Searchable picker over the FULL category or brand list, for when none of the suggested chips
 * is right. Categories are limited to leaves (a product must sit on a leaf).
 */
export function BrowseSheet({ kind, onClose, onPick }: {
  kind: 'category' | 'brand' | null;
  onClose: () => void;
  onPick: (id: string, label: string) => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!kind) return undefined;
    let active = true;
    setRows(null); setError(null); setQuery('');
    (async () => {
      try {
        if (kind === 'brand') {
          const brands = await getCatalogBrands();
          if (active) setRows(brands.map(b => ({ id: b.id, label: b.name, sub: '' }))
            .sort((a, b) => a.label.localeCompare(b.label)));
        } else {
          const categories = await getCatalogCategories();
          const byId = new Map(categories.map(c => [c.id, c]));
          const leaves = categories.filter(c => c.parentId && c.isLeaf !== false);
          if (active) setRows(leaves.map(c => ({
            id: c.id, label: c.label,
            sub: `${byId.get(c.parentId!)?.label ?? ''}${c.gender && c.gender !== 'unisex' ? ` · ${c.gender === 'her' ? 'Women' : 'Men'}` : ''}`,
          })).sort((a, b) => a.sub.localeCompare(b.sub) || a.label.localeCompare(b.label)));
        }
      } catch (e) {
        if (active) setError(errorMessage(e, 'Could not load the list'));
      }
    })();
    return () => { active = false; };
  }, [kind]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!rows) return [];
    return needle ? rows.filter(r => `${r.label} ${r.sub}`.toLowerCase().includes(needle)) : rows;
  }, [rows, query]);

  return (
    <BottomSheet visible={!!kind} onClose={onClose} avoidKeyboard>
      <SheetSurface style={styles.sheet}>
        <AppText variant="cardTitle" color={colors.ink}>
          {kind === 'brand' ? 'Choose a brand' : 'Choose a category'}
        </AppText>
        <TextInput value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={colors.meta}
          style={styles.search} autoCorrect={false} accessibilityLabel="Search the list" />
        {error ? <AppText variant="body" color={colors.danger}>{error}</AppText> : null}
        {!rows && !error ? <ActivityIndicator color={colors.ink} /> : null}
        <FlatList data={visible} keyExtractor={r => r.id} keyboardShouldPersistTaps="handled" style={styles.list}
          ListEmptyComponent={rows ? <AppText variant="body" color={colors.meta}>Nothing matches that search.</AppText> : null}
          renderItem={({ item }) => (
            <PressableScale onPress={() => onPick(item.id, item.label)} style={styles.row}
              accessibilityRole="button" accessibilityLabel={`${item.label} ${item.sub}`.trim()}>
              <View>
                <AppText variant="bodyMedium" color={colors.ink}>{item.label}</AppText>
                {item.sub ? <AppText variant="meta" color={colors.meta}>{item.sub}</AppText> : null}
              </View>
            </PressableScale>
          )} />
      </SheetSurface>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { padding: spacing.lg, gap: spacing.sm, maxHeight: '80%' },
  search: { borderWidth: 1, borderColor: colors.hairline, borderRadius: radii.sm, padding: spacing.sm, color: colors.ink },
  list: { flexGrow: 0 },
  row: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.hairline },
});
