import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import type { RootStackParamList } from '../navigation/types';
import { getGuestConfig } from '../api/guestSession';
import { useGuestSummary } from '../api/guest';
import { errorMessage } from '../api/request';
import { useGuest } from '../store/guest';
import { colors, radii, spacing } from '../theme/theme';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { useToast } from './Toast';

/**
 * "Explore first" entry on the signup and login screens. Hidden when the admin has switched
 * guest mode off (and no guest exists yet), or when the config can't be fetched, so a dead
 * button is never shown. Starting a guest swaps the logged-out navigator onto the guest home
 * (see RootNavigator); an existing guest just navigates back to it.
 */
export function GuestEntryLink() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useToast();
  const guestId = useGuest((s) => s.guestId);
  const start = useGuest((s) => s.start);
  const [busy, setBusy] = useState(false);

  const config = useQuery({
    queryKey: ['guest-config'],
    queryFn: getGuestConfig,
    staleTime: 60_000,
    retry: false,
  });
  const summary = useGuestSummary();

  const max = summary.data?.maxProducts ?? config.data?.maxProducts;
  if (!guestId && !config.data?.enabled) return null;

  const onPress = async () => {
    if (busy) return;
    if (guestId) {
      navigation.navigate('Main');
      return;
    }
    setBusy(true);
    try {
      await start(); // remounts the logged-out stack onto the guest home
    } catch (e) {
      toast.show(errorMessage(e, "Couldn't start. Check your connection and try again."), 'error');
      setBusy(false);
    }
  };

  const title = guestId ? 'Back to your products' : 'Explore first';
  const hint = guestId
    ? summary.data
      ? `${summary.data.productCount} of ${summary.data.maxProducts} free products added`
      : 'Pick up where you left off'
    : `Add up to ${max ?? 'a few'} products, no account needed`;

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
