import React from 'react';
import { remaining, useAllowance } from '../api/allowance';
import { colors } from '../theme/theme';
import { AppText } from './AppText';

/**
 * "Uses 1 of 3 free AI runs left" under an AI action. Renders nothing for a verified store
 * (no allowance), or until the allowance has loaded, so it can be dropped next to any generate button.
 */
export function AiAllowanceHint() {
  const { tier, allowance } = useAllowance();
  const left = remaining(allowance?.mockups);
  if (!allowance || left == null) return null;
  const limitedBy = tier === 'guest' ? 'Create your store' : 'Verify your store';
  return (
    <AppText variant="meta" color={left === 0 ? colors.danger : colors.meta}>
      {left === 0
        ? `Free AI runs used up. ${limitedBy} to keep generating.`
        : `Uses 1 of your ${left} free AI run${left === 1 ? '' : 's'} left.`}
    </AppText>
  );
}
