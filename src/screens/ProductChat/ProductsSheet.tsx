import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BottomSheet, AppText, Icon, PressableScale, PrimaryButton, SheetSurface } from '../../components';
import type { ProductChatSession } from '../../api/catalogManagement';
import { colors, radii, spacing } from '../../theme/theme';
import { Photo } from './Photo';
import { SheetHeader, sheetStyle } from './SheetHeader';

/** A chat's label: the product's name once it has one, else what is known about it. */
export function sessionTitle(session: ProductChatSession): string {
  return session.summary?.name?.trim() || session.draft?.name?.trim() || 'New product';
}

/**
 * One conversation per product. This lists them so the retailer can jump between drafts, and
 * start a fresh chat instead of piling a second product into the current one.
 */
export function ProductsSheet({ visible, onClose, sessions, currentId, onOpen, onNew }: {
  visible: boolean;
  onClose: () => void;
  sessions: ProductChatSession[];
  currentId: string | undefined;
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <SheetSurface style={sheetStyle}>
        <SheetHeader title="Your products" />
        <PrimaryButton label="Start a new product" onPress={() => { onClose(); onNew(); }} />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {sessions.map(item => {
            const hero = item.summary?.heroUrl ?? item.draft?.heroUrl ?? null;
            const current = item.id === currentId;
            return (
              <PressableScale key={item.id} onPress={() => { onClose(); if (!current) onOpen(item.id); }}
                style={[styles.row, current && styles.current]} accessibilityRole="button"
                accessibilityLabel={`${sessionTitle(item)}${current ? ', open now' : ''}`}>
                {hero ? <Photo url={hero} style={styles.thumb} label="Product photo" /> : (
                  <View style={[styles.thumb, styles.noThumb]}><Icon name="camera-outline" size={20} color={colors.meta} /></View>
                )}
                <View style={styles.flex}>
                  <AppText variant="bodyMedium" color={colors.ink} numberOfLines={1}>{sessionTitle(item)}</AppText>
                  <AppText variant="meta" color={item.isPublished ? colors.success : colors.meta}>
                    {item.isPublished ? 'Live' : item.listingId ? 'Draft' : 'Not started'}
                  </AppText>
                </View>
                {current ? <Icon name="checkmark-circle" size={20} color={colors.ink} /> : null}
              </PressableScale>
            );
          })}
        </ScrollView>
      </SheetSurface>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { maxHeight: 360 },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radii.card, backgroundColor: colors.canvas },
  current: { borderWidth: 1.5, borderColor: colors.ink },
  thumb: { width: 48, height: 60, borderRadius: radii.sm },
  noThumb: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
});
