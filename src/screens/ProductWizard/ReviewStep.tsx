import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import {
  AppText,
  Banner,
  Icon,
  KeyboardStickyView,
  PressableScale,
  PrimaryButton,
  Screen,
  useToast,
} from '../../components';
import { ScreenProps } from '../../navigation/types';
import {
  commitProductDraft,
  validateProductDraft,
  type PublishBlocker,
} from '../../api/productCommit';
import { getProductReadiness, updateListing } from '../../api/catalogManagement';
import { useProductDraft } from '../../store/productDraft';
import { useAllowance } from '../../api/allowance';
import { useIsGuest } from '../../store/auth';
import { useAllowancePrompt } from '../../store/allowancePrompt';
import { publishMissing } from '../../utils/publishMissing';
import { colors, radii, spacing } from '../../theme/theme';
import { BasicInfoFields, DetailsFields, GalleryField } from './ProductFields';
import { WizardHeader } from './WizardHeader';
import { useExitWizardToHome } from './useExitToHome';

export function ReviewStep({ navigation }: ScreenProps<'ProductWizardReview'>) {
  const d = useProductDraft();
  const qc = useQueryClient();
  const exitHome = useExitWizardToHome();
  const toast = useToast();
  const isGuest = useIsGuest();
  const { tier } = useAllowance();

  const missing = publishMissing(d);
  // A draft is the primary action while the product is not ready to publish.
  const draftFirst = d.mode === 'create' || d.editingStatus === 'draft';
  const scrollRef = useRef<ScrollView>(null);
  const showRequired = () => {
    // Everything is on this page: mark what is missing and bring the summary into view.
    d.setShowMissing(true);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<false | 'draft' | 'publish'>(false);
  const [error, setError] = useState<string | null>(null);
  // Set when Publish was pressed on an incomplete product: the product IS saved
  // as a draft, and these are the things standing between it and going live.
  const [blockers, setBlockers] = useState<PublishBlocker[] | null>(null);

  const commit = async (publish: boolean) => {
    let savedListingId: string | null = null;
    const problems = validateProductDraft();
    if (problems.length) {
      setError(`Complete these before saving: ${problems.join(', ')}.`);
      setBlockers(null);
      return;
    }
    setBusy(publish ? 'publish' : 'draft');
    setError(null);
    setBlockers(null);
    try {
      const listing = await commitProductDraft({ publish: false });
      savedListingId = listing.id;
      qc.invalidateQueries({ queryKey: ['listings'] });
      qc.invalidateQueries({ queryKey: ['retailer-me'] }); // the allowance meters live here
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['listing', listing.id] });

      // A guest can only draft: land back on the guest home (it has no product page) and, if
      // they pressed Publish, explain that going live needs an account.
      if (isGuest) {
        navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
        d.startCreate();
        if (publish) useAllowancePrompt.getState().open('publish');
        else toast.show('Saved as a draft', 'success');
        return;
      }

      // Going live is verified-only: the product is saved as a draft and the sheet says what unlocks it.
      if (publish && tier === 'unverified') {
        useAllowancePrompt.getState().open('publish');
      } else if (publish) {
        const readiness = await getProductReadiness(listing.id);
        if (!readiness.canPublish) {
          setBlockers(readiness.publishIssues.map((issue) => ({
            id: issue.code,
            label: issue.message,
            step: issue.field === 'store' ? undefined : issue.field === 'variants' ? 'ProductWizardVariants'
              : ['description', 'descriptionLong', 'listingPolicy'].includes(issue.field)
                ? 'ProductWizardDetails' : 'ProductWizardBasics',
          })));
          setBusy(false);
          return;
        }
        await updateListing(listing.id, { status: 'active' });
      }

      const id = listing.id;
      navigation.reset({
        index: 1,
        routes: [{ name: 'Main' }, { name: 'ProductDetail', params: { id } }],
      });
      // Clear the draft after navigating away so this screen doesn't re-render empty.
      d.startCreate();
    } catch (e: any) {
      // The backend refused to flip the listing live (assertListingPublishable).
      // Everything before that leg already persisted, so this is a saved draft,
      // not a lost product — say so, and fall back to the server's own reason
      // when our mirrored checks somehow found nothing.
      if (publish && e?.code === 'cannot_publish_incomplete') {
        const issues = Array.isArray(e?.details?.issues) ? e.details.issues : [];
        const mirrored: PublishBlocker[] = issues.map((issue: { code: string; field: string; message: string }) => ({
          id: issue.code, label: issue.message,
          step: issue.field === 'store' ? undefined : issue.field === 'variants' ? 'ProductWizardVariants'
            : ['description', 'descriptionLong', 'listingPolicy'].includes(issue.field)
              ? 'ProductWizardDetails' : 'ProductWizardBasics',
        }));
        setBlockers(
          mirrored.length
            ? mirrored
            : [
                {
                  id: 'server',
                  label: e?.message ?? 'This product is not ready to go live yet',
                  step: 'ProductWizardDetails',
                },
              ],
        );
        setBusy(false);
        return;
      }
      setError(savedListingId
        ? `Saved as a draft. ${e?.message ?? 'Publishing could not be completed. Please try again.'}`
        : (e?.message ?? 'Could not save the product'));
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!dragging}
        contentContainerStyle={styles.content}
      >
        <WizardHeader step={4} onBack={exitHome} />

        {error ? <Banner tone="danger" title="Couldn't save" message={error} /> : null}

        {/* Shown only after the retailer taps "Publish" while details are missing. */}
        {d.showMissing && missing.length > 0 ? (
          <View style={styles.pendingCard}>
            <AppText variant="bodyMedium" color={colors.danger}>
              {`${missing.length} required detail${missing.length === 1 ? '' : 's'} pending`}
            </AppText>
            <AppText variant="meta" color={colors.meta}>
              {missing.map((m) => m.label).join(' · ')}
            </AppText>
          </View>
        ) : null}

        {/* Saved, but held back from going live (server-side check). */}
        {blockers?.length ? (
          <View style={styles.blockCard}>
            <View style={styles.blockHead}>
              <Icon name="warning" size={22} color="#B8860B" style={styles.blockIcon} />
              <View style={styles.blockHeadText}>
                <AppText variant="bodyMedium" color={colors.ink}>
                  Saved as a draft — not live yet
                </AppText>
                <AppText variant="meta" color={colors.meta}>
                  {`Your product is safe. Add ${
                    blockers.length === 1 ? 'this' : 'these'
                  } to publish it, then tap Publish again.`}
                </AppText>
              </View>
            </View>
            {blockers.map((b) => (
              <View key={b.id} style={styles.blockRow}>
                <AppText variant="body" color={colors.ink} style={styles.flexText}>
                  {b.label}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}

        <Section title="Images">
          <GalleryField onDragging={setDragging} />
        </Section>

        <Section title="Basic information">
          <BasicInfoFields showStock />
        </Section>

        <Section title="Product details">
          <DetailsFields />
        </Section>

        {/* Colour products keep their colour/size editor; single products have no variants UI. */}
        {d.variantMode === 'color_size' ? (
          <PressableScale
            onPress={() => navigation.navigate('ProductWizardVariants')}
            style={styles.variantsLink}
            toScale={0.98}
          >
            <AppText variant="bodyMedium" color={colors.ink} style={styles.flexText}>
              Colour & size variants
            </AppText>
            <Icon name="chevron-forward" size={18} color={colors.meta} />
          </PressableScale>
        ) : null}
      </ScrollView>

      <KeyboardStickyView style={styles.footer} minBottom={spacing.md}>
        <PrimaryButton
          label={d.mode === 'edit' ? 'Save changes' : 'Save draft'}
          tone="accent"
          loading={busy === 'draft'}
          disabled={busy === 'publish'}
          onPress={() => commit(false)}
        />
        {/* Publishing is a quiet line under Save draft, not a second button. While details are
            missing, tapping it marks them on this page; once nothing is missing it publishes. */}
        {draftFirst ? (
          <PressableScale
            onPress={missing.length > 0 ? showRequired : () => commit(true)}
            haptic={false}
            disabled={busy !== false}
            style={styles.requiredNote}
          >
            <Icon
              name={missing.length > 0 ? 'information-circle-outline' : 'rocket-outline'}
              size={16}
              color={missing.length > 0 ? colors.meta : colors.ink}
            />
            <AppText
              variant={missing.length > 0 ? 'meta' : 'bodyMedium'}
              color={missing.length > 0 ? colors.meta : colors.ink}
            >
              {busy === 'publish'
                ? 'Publishing…'
                : missing.length > 0
                  ? 'Publish · fill the required details first'
                  : isGuest ? 'Publish · create an account to go live' : 'Publish now'}
            </AppText>
            <Icon name="chevron-forward" size={14} color={colors.meta} />
          </PressableScale>
        ) : null}
      </KeyboardStickyView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="sectionLabel" color={colors.meta}>
        {title}
      </AppText>
      {/* Fields sit straight on the page (as in the wizard steps), not in a white card. */}
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: spacing.md, paddingBottom: spacing.lg, gap: spacing.lg },
  section: { gap: spacing.sm },
  sectionBody: { gap: spacing.lg },
  pendingCard: {
    backgroundColor: 'rgba(220,38,38,0.08)',
    borderRadius: radii.card,
    padding: spacing.md,
    gap: 2,
  },
  blockCard: {
    backgroundColor: 'rgba(200,140,0,0.12)',
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  blockHead: { flexDirection: 'row', gap: spacing.md },
  blockIcon: { marginTop: 1 },
  blockHeadText: { flex: 1, gap: 2 },
  blockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  variantsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  flexText: { flex: 1 },
  footer: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.canvas,
  },
  requiredNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
});
