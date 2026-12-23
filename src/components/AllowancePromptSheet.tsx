import React from 'react';
import { StyleSheet } from 'react-native';
import { navigationRef } from '../services/push';
import { useAllowance } from '../api/allowance';
import { useAllowancePrompt } from '../store/allowancePrompt';
import { promptCopy } from '../utils/allowanceCopy';
import { colors, radii, spacing } from '../theme/theme';
import { AppText } from './AppText';
import { BottomSheet, SheetSurface } from './BottomSheet';
import { PrimaryButton } from './PrimaryButton';

/**
 * The one "you can't do that yet" sheet. Mounted once at the app root and driven by
 * `useAllowancePrompt`, so every refusal (cap, AI budget, publish, any other account-only or
 * verified-only action) reads the same. A guest is asked to sign up; a signed-up store that is
 * not verified yet is asked to verify (see utils/allowanceCopy).
 */
export function AllowancePromptSheet() {
  const reason = useAllowancePrompt((s) => s.reason);
  const close = useAllowancePrompt((s) => s.close);
  const { tier, allowance } = useAllowance();

  const go = (fn: () => void) => () => {
    close();
    if (navigationRef.isReady()) fn();
  };

  const copy = reason ? promptCopy(tier, reason, allowance?.products.limit) : null;

  return (
    <BottomSheet visible={!!reason} onClose={close}>
      <SheetSurface style={styles.sheet}>
        <AppText variant="cardTitle" color={colors.ink} style={styles.title}>
          {copy?.title}
        </AppText>
        <AppText variant="body" color={colors.meta}>
          {copy?.body}
        </AppText>
        {copy ? (
          <PrimaryButton
            label={copy.primary.label}
            tone="accent"
            onPress={go(() => navigationRef.navigate(copy.primary.target))}
          />
        ) : null}
        {copy?.showLogin ? (
          <PrimaryButton
            label="I already have an account"
            tone="ink"
            onPress={go(() => navigationRef.navigate('Login'))}
          />
        ) : null}
        <PrimaryButton label="Not now" tone="ghost" onPress={close} />
      </SheetSurface>
    </BottomSheet>
  );
}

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
