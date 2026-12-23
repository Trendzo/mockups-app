import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { AppText } from './AppText';
import { AddProductSheet } from './AddProductSheet';
import { Banner } from './Banner';
import { EmptyState } from './EmptyState';
import { ListRow } from './ListRow';
import { PrimaryButton } from './PrimaryButton';
import { Screen } from './Screen';
import { ScreenHeader } from './ScreenHeader';
import { useToast } from './Toast';
import { remaining, useAllowance } from '../api/allowance';
import { useListings } from '../api/catalogHooks';
import { errorMessage } from '../api/request';
import { useAllowancePrompt } from '../store/allowancePrompt';
import { openDraftInWizard } from '../utils/openDraft';
import { plural } from '../utils/format';
import { colors, radii, spacing } from '../theme/theme';

interface Props {
  navigation: Pick<NativeStackNavigationProp<RootStackParamList>, 'navigate'>;
  /** Screen title, e.g. "Your products". */
  title: string;
  /** Shown under the allowance bar. */
  allowanceHint: (atCap: boolean) => string;
  /** Empty-state copy. */
  emptyMessage: string;
  /** Sheet hint inside "Add a product". */
  addHint: string;
  /** Where the account stands on the next tier (sign up / verify): the tier's call to action. */
  footer: React.ReactNode;
}

/**
 * The home of a store that is not selling yet: build products up to the tier's cap (admin-set),
 * with the allowance meter and the next step underneath. Shared by the guest home and the
 * unverified store's Home tab, so both build products in the same place (DRY).
 */
export function DraftWorkspace({ navigation, title, allowanceHint, emptyMessage, addHint, footer }: Props) {
  const toast = useToast();
  const qc = useQueryClient();
  const { allowance, refetch } = useAllowance();
  const listings = useListings();
  const openPrompt = useAllowancePrompt((s) => s.open);

  const [addOpen, setAddOpen] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const products = listings.data ?? [];
  const max = allowance?.products.limit;
  const count = allowance?.products.used ?? products.length;
  const atCap = max != null && count >= max;
  const aiLeft = remaining(allowance?.mockups);

  const onAdd = () => (atCap ? openPrompt('limit') : setAddOpen(true));

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([listings.refetch(), refetch(), qc.invalidateQueries({ queryKey: ['retailer-me'] })]);
    setRefreshing(false);
  };

  const open = async (id: string) => {
    if (opening) return;
    setOpening(id);
    try {
      await openDraftInWizard(navigation, id);
    } catch (e) {
      toast.show(errorMessage(e, "Couldn't open this product."), 'error');
    } finally {
      setOpening(null);
    }
  };

  return (
    <Screen edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ink} />}
      >
        <ScreenHeader overline="Trendzo Studio" title={title} />

        {/* How much of the allowance is used. */}
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <AppText variant="bodyMedium" color={colors.ink}>
              {max != null ? `${count} of ${max} products` : 'Products'}
            </AppText>
            {aiLeft != null ? (
              <AppText variant="meta" color={colors.meta}>
                {plural(aiLeft, 'AI run')} left
              </AppText>
            ) : null}
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${max ? Math.min(100, (count / max) * 100) : 0}%` }]} />
          </View>
          <AppText variant="meta" color={colors.meta}>
            {allowanceHint(atCap)}
          </AppText>
        </View>

        <PrimaryButton label="Add a product" tone="accent" onPress={onAdd} />

        {listings.isError && !listings.data ? (
          <Banner tone="warning" title="Couldn't load your products" message="Pull down to retry." />
        ) : null}

        {listings.isLoading ? null : products.length === 0 ? (
          <EmptyState icon="shirt-outline" title="No products yet" message={emptyMessage} />
        ) : (
          <View style={styles.list}>
            {products.map((p) => (
              <ListRow
                key={p.id}
                icon="shirt-outline"
                label={p.name || 'Untitled product'}
                hint={`${p.status === 'active' ? 'Live' : 'Draft'} · ${plural(p.galleryUrls?.length ?? 0, 'photo')}`}
                onPress={() => open(p.id)}
                right={opening === p.id ? <AppText variant="meta" color={colors.meta}>Opening…</AppText> : undefined}
              />
            ))}
          </View>
        )}

        {footer}
      </ScrollView>

      <AddProductSheet visible={addOpen} onClose={() => setAddOpen(false)} options={{ chat: true }} hint={addHint} />
    </Screen>
  );
}

/** A tinted card for the tier's next step (sign up / verify), shared by both homes. */
export const workspaceCardStyle = {
  backgroundColor: colors.surface,
  borderRadius: radii.card,
  padding: spacing.md,
  gap: spacing.sm,
} as const;

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xl, gap: spacing.md },
  card: workspaceCardStyle,
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.canvas, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  list: { gap: spacing.sm },
});
