import React from 'react';
import { useGuestSummary } from '../api/guest';
import { useIsGuest } from '../store/guest';
import { colors } from '../theme/theme';
import { AppText } from './AppText';

/**
 * "Uses 1 of 3 free AI runs left" under an AI action. Renders nothing for a real retailer, or
 * until the guest's allowance has loaded, so it can be dropped next to any generate button.
 */
export function GuestAiHint() {
  const isGuest = useIsGuest();
  const { data } = useGuestSummary();
  if (!isGuest || !data) return null;
  const { used, limit } = data.usage.mockup;
  const left = Math.max(0, limit - used);
  return (
    <AppText variant="meta" color={left === 0 ? colors.danger : colors.meta}>
      {left === 0
        ? 'Free AI runs used up. Create an account to keep generating.'
        : `Uses 1 of your ${left} free AI run${left === 1 ? '' : 's'} left.`}
    </AppText>
  );
}
