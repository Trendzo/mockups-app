import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import type { RootStackParamList } from '../navigation/types';
import { getGuestConfig, startGuest } from '../api/guestSession';
import { useAllowance } from '../api/allowance';
import { errorMessage } from '../api/request';
import { useIsGuest } from '../store/auth';
import { colors, radii, spacing } from '../theme/theme';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { useToast } from './Toast';

/**
 * "Explore first" entry on the signup and login screens. Hidden when the admin has switched
 * guest mode off (and this device has no guest yet), or when the config can't be fetched, so a
 * dead button is never shown. Starting a guest signs this device into a guest workspace, which
 * swaps the navigator onto the guest home (see RootNavigator); an existing guest just goes back.
 */
export function GuestEntryLink() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useToast();
  const isGuest = useIsGuest();
  const { allowance } = useAllowance();
  const [busy, setBusy] = useState(false);

  const config = useQuery({
    queryKey: ['guest-config'],
    queryFn: getGuestConfig,
    staleTime: 60_000,
    retry: false,
  });

  if (!isGuest && !config.data?.enabled) return null;

  const onPress = async () => {
    if (busy) return;
    if (isGuest) {
      navigation.navigate('Main');
      return;
    }
    setBusy(true);
    try {
      await startGuest(); // remounts the navigator onto the guest home
    } catch (e) {
      toast.show(errorMessage(e, "Couldn't start. Check your connection and try again."), 'error');
      setBusy(false);
    }
  };

  const title = isGuest ? 'Back to your products' : 'Explore first';
  const hint = isGuest
    ? allowance
      ? `${allowance.products.used} of ${allowance.products.limit} free products added`
      : 'Pick up where you left off'
    : 'Add a few products, no account needed';

  return (
    <PressableScale
      onPress={onPress}
      disabled={busy}
      toScale={0.98}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
    >
      <View style={styles.icon}>
        <Icon name="sparkles-outline" size={18} color={colors.accentInk} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyMedium" color={colors.ink}>
          {busy ? 'Setting things up…' : title}
        </AppText>
        <AppText variant="meta" color={colors.meta}>
          {hint}
        </AppText>
      </View>
      <Icon name="chevron-forward" size={18} color={colors.meta} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
});
