import { useQuery } from '@tanstack/react-query';
import { req, http, retryUnlessClientError } from './request';
import { useGuest, useIsGuest } from '../store/guest';

/** What the guest has used so far; limits come from the admin-controlled platform config. */
export interface GuestSummary {
  productCount: number;
  maxProducts: number;
  usage: Record<'mockup' | 'chat_turn' | 'voice' | 'upload', { used: number; limit: number }>;
  /** The signup application this guest linked, if any. */
  application: { id: string; status: string } | null;
}

export const GUEST_SUMMARY_KEY = ['guest-summary'] as const;

export const getGuestSummary = () => req<GuestSummary>(() => http.get('/retailer/guest'));

/** Live counters for the guest home / hints. Disabled for real accounts. */
export function useGuestSummary() {
  const isGuest = useIsGuest();
  const token = useGuest((s) => s.token);
  return useQuery({
    queryKey: GUEST_SUMMARY_KEY,
    queryFn: getGuestSummary,
    enabled: isGuest && !!token,
    staleTime: 10_000,
    retry: retryUnlessClientError,
  });
}

/** Login trigger: a real account takes over this device's guest drafts. */
export const claimGuest = (cred: { guestId: string; secret: string }) =>
  req<{ moved: number }>(() => http.post('/retailer/guest/claim', cred));
