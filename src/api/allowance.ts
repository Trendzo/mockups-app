import { useRetailerMe } from './onboardingHooks';
import { useAuth } from '../store/auth';
import type { Allowance, RetailerTier } from '../types/onboarding';

/** One meter of an allowance: what is used against what the admin allows. */
export const remaining = (m?: { used: number; limit: number } | null): number | undefined =>
  m ? Math.max(0, m.limit - m.used) : undefined;

/**
 * What tier the signed-in account is on, and what it has spent against that tier's limits.
 * Both come from GET /retailer/me (the server derives the tier from the data); until it loads,
 * a guest account is still known to be a guest from the stored profile.
 */
export function useAllowance() {
  const signedIn = useAuth((s) => !!s.token);
  const localGuest = useAuth((s) => s.retailer?.status === 'guest');
  const me = useRetailerMe(signedIn);
  const tier: RetailerTier | undefined = me.data?.tier ?? (localGuest ? 'guest' : undefined);
  const allowance: Allowance | null = me.data?.allowance ?? null;
  return { tier, allowance, isLoading: me.isLoading, refetch: me.refetch };
}
