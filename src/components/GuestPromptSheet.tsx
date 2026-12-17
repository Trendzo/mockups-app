import React from 'react';
import { StyleSheet } from 'react-native';
import { navigationRef } from '../services/push';
import { useGuestSummary } from '../api/guest';
import { useIsGuest } from '../store/guest';
import { GuestPromptReason, useGuestPrompt } from '../store/guestPrompt';
import { useOnboarding } from '../store/onboarding';
import { colors, radii, spacing } from '../theme/theme';
import { AppText } from './AppText';
import { BottomSheet, SheetSurface } from './BottomSheet';
import { PrimaryButton } from './PrimaryButton';

/**
 * The one "you need an account for that" sheet. Mounted once at the app root and driven by
 * `useGuestPrompt`, so every refusal (cap, AI budget, publish, any other account-only action)
 * reads the same. If the guest already applied, the copy and CTAs change: they should never be
 * asked to sign up twice.
 */
export function GuestPromptSheet() {
  const reason = useGuestPrompt((s) => s.reason);
  const close = useGuestPrompt((s) => s.close);
  const isGuest = useIsGuest();
  const applied = useOnboarding((s) => !!s.applicationId);
  const applicationId = useOnboarding((s) => s.applicationId);
  const ownerEmail = useOnboarding((s) => s.ownerEmail);
  const summary = useGuestSummary();
  const max = summary.data?.maxProducts;

  const go = (fn: () => void) => () => {
    close();
    if (navigationRef.isReady()) fn();
  };

  const copy = reason ? COPY[reason](max) : null;

  return (
    <BottomSheet visible={!!reason && isGuest} onClose={close}>
      <SheetSurface style={styles.sheet}>
        <AppText variant="cardTitle" color={colors.ink} style={styles.title}>
          {copy?.title}
        </AppText>
        <AppText variant="body" color={colors.meta}>
          {applied
            ? 'Your application is with us. You can publish as soon as it is approved, and everything you have made so far comes with you.'
            : copy?.body}
        </AppText>
        {applied && applicationId && ownerEmail ? (
          <PrimaryButton
            label="View application status"
            tone="accent"
            onPress={go(() =>
              navigationRef.navigate('ApplicationStatus', { applicationId, email: ownerEmail }),
            )}
          />
        ) : (
          <PrimaryButton
            label="Create free account"
            tone="accent"
            onPress={go(() => navigationRef.navigate('ApplicationForm'))}
          />
        )}
        {applied ? null : (
          <PrimaryButton
            label="I already have an account"
            tone="ink"
            onPress={go(() => navigationRef.navigate('Login'))}
          />
        )}
        <PrimaryButton label={applied ? 'Keep editing' : 'Not now'} tone="ghost" onPress={close} />
      </SheetSurface>
    </BottomSheet>
  );
}

const COPY: Record<GuestPromptReason, (max?: number) => { title: string; body: string }> = {
  limit: (max) => ({
    title: max ? `You've added ${max} products` : "You've used your free products",
    body: 'Create a free account to add more products and put them in front of shoppers. Your drafts move over with you.',
  }),
  publish: () => ({
    title: 'Create an account to publish',
    body: 'Your product is saved as a draft. Sign up and, once your store is approved, you can take it live for shoppers near you.',
  }),
  ai: () => ({
    title: 'Free AI runs used up',
    body: 'Create an account to keep generating photos and listings, or add products by hand.',
  }),
  signup: () => ({
    title: 'This needs an account',
    body: 'Create a free account to use this. Your drafts move over with you.',
  }),
};

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: { fontSize: 20, lineHeight: 24 },
});
