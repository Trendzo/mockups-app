import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import {
  AppText,
  Banner,
  EmptyState,
  ListRow,
  PrimaryButton,
  Screen,
  ScreenHeader,
  useToast,
} from '../components';
import { AddProductSheet } from '../components/AddProductSheet';
import { ScreenProps } from '../navigation/types';
import { GUEST_SUMMARY_KEY, useGuestSummary } from '../api/guest';
import { useListings } from '../api/catalogHooks';
import { errorMessage } from '../api/request';
import { useGuestPrompt } from '../store/guestPrompt';
import { useOnboarding } from '../store/onboarding';
import { openDraftInWizard } from '../utils/openDraft';
import { plural } from '../utils/format';
import { colors, radii, spacing } from '../theme/theme';

/**
 * Home for a logged-out GUEST: build up to N draft products (N is admin-controlled), then
 * sign up to add more or publish. Registered as the `Main` route of the logged-out stack so
 * the wizard's existing "back to Main" resets land here.
 */
export function GuestHomeScreen({ navigation }: ScreenProps<'Main'>) {
  const toast = useToast();
  const qc = useQueryClient();
  const summary = useGuestSummary();
  const listings = useListings();
  const openPrompt = useGuestPrompt((s) => s.open);
  const applicationId = useOnboarding((s) => s.applicationId);
  const ownerEmail = useOnboarding((s) => s.ownerEmail);

  const [addOpen, setAddOpen] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const products = listings.data ?? [];
  const max = summary.data?.maxProducts;
  const count = summary.data?.productCount ?? products.length;
  const atCap = max != null && count >= max;
  const mockup = summary.data?.usage.mockup;
  const aiLeft = mockup ? Math.max(0, mockup.limit - mockup.used) : undefined;
  const applied = !!applicationId && !!ownerEmail;
  const appStatus = summary.data?.application?.status;

  const onAdd = () => (atCap ? openPrompt('limit') : setAddOpen(true));

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([listings.refetch(), qc.invalidateQueries({ queryKey: GUEST_SUMMARY_KEY })]);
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
        <ScreenHeader overline="Trendzo Studio" title="Your products" />

        {/* How much of the free allowance is used. */}
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <AppText variant="bodyMedium" color={colors.ink}>
              {max != null ? `${count} of ${max} free products` : 'Free products'}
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
            {atCap
              ? 'You have used your free products. Create an account to add more.'
              : 'Drafts are saved. Create an account to publish and add more.'}
          </AppText>
        </View>

        <PrimaryButton label="Add a product" tone="accent" onPress={onAdd} />

        {summary.isError && !summary.data ? (
          <Banner
            tone="warning"
            title="Couldn't load your allowance"
            message="Pull down to retry. You can keep adding products."
          />
        ) : null}

        {listings.isLoading ? null : products.length === 0 ? (
          <EmptyState
            icon="shirt-outline"
            title="No products yet"
            message="Photograph a garment, enter the details yourself, or chat with the assistant. Nothing goes live until you have an account."
          />
        ) : (
          <View style={styles.list}>
            {products.map((p) => (
              <ListRow
                key={p.id}
                icon="shirt-outline"
                label={p.name || 'Untitled product'}
                hint={`Draft · ${plural(p.galleryUrls?.length ?? 0, 'photo')}`}
                onPress={() => open(p.id)}
                right={opening === p.id ? <AppText variant="meta" color={colors.meta}>Opening…</AppText> : undefined}
              />
            ))}
          </View>
        )}

        {/* Where this guest stands on getting a real account. */}
        {applied ? (
          <Banner
            tone={appStatus === 'rejected' ? 'danger' : appStatus === 'approved' ? 'success' : 'pending'}
            title={
              appStatus === 'approved'
                ? 'Approved - log in to publish'
                : appStatus === 'rejected'
                  ? 'Your application needs changes'
                  : 'Application under review'
            }
            message={
              appStatus === 'approved'
                ? 'Your drafts will be waiting in your catalogue.'
                : 'You can keep adding products while we review it.'
            }
            actionLabel={appStatus === 'approved' ? 'Log in' : 'View status'}
            onAction={() =>
              appStatus === 'approved'
                ? navigation.navigate('Login')
                : navigation.navigate('ApplicationStatus', {
                    applicationId: applicationId!,
                    email: ownerEmail!,
                  })
            }
          />
        ) : (
          <View style={styles.card}>
            <AppText variant="bodyMedium" color={colors.ink}>
              Ready to sell?
            </AppText>
            <AppText variant="meta" color={colors.meta}>
              Create your free store account to publish. Everything you have made here comes with you.
            </AppText>
            <PrimaryButton
              label="Create free account"
              tone="ink"
              onPress={() => navigation.navigate('ApplicationForm')}
            />
            <PrimaryButton label="I already have an account" tone="ghost" onPress={() => navigation.navigate('Login')} />
          </View>
        )}
      </ScrollView>

      <AddProductSheet
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        options={{ chat: true }}
        hint="Saved as drafts. Create an account whenever you are ready to publish."
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xl, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.canvas, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  list: { gap: spacing.sm },
});
