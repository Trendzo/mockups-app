import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components';
import { claimGuest } from '../api/guestSession';
import { useAuth } from '../store/auth';
import { plural } from '../utils/format';

/**
 * Login trigger of the guest claim: a real account that signs in on a device holding a guest
 * workspace takes the drafts over (`pendingClaim`, set by `setAuth`). The other trigger, signup,
 * upgrades the guest in place and leaves nothing to claim.
 * Runs once per credential per launch, only when the account has a store to receive them.
 *
 * Failure handling keeps the credential whenever a later attempt could still work:
 *  - session_not_found / session_revoked -> already moved (or deleted): forget it, silently
 *  - guest_claim_blocked / 403           -> this account can't take them (staff, terminated): keep + one hint
 *  - guest_busy / network                -> keep; retried on the next launch
 */
export function useGuestClaim(ready: boolean) {
  const pending = useAuth((s) => s.pendingClaim);
  const toast = useToast();
  const qc = useQueryClient();
  const attempted = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !pending || attempted.current === pending.id) return;
    attempted.current = pending.id;
    (async () => {
      const auth = useAuth.getState();
      try {
        const { moved } = await claimGuest(pending);
        auth.clearPendingClaim();
        void qc.invalidateQueries({ queryKey: ['listings'] });
        void qc.invalidateQueries({ queryKey: ['inventory'] });
        void qc.invalidateQueries({ queryKey: ['retailer-me'] });
        if (moved > 0) {
          toast.show(
            `${plural(moved, 'product')} from your trial ${moved === 1 ? 'is' : 'are'} in your catalogue as ${moved === 1 ? 'a draft' : 'drafts'}`,
            'success',
          );
        }
      } catch (e) {
        const code = (e as { code?: string })?.code;
        const status = (e as { status?: number })?.status;
        if (code === 'session_not_found' || code === 'session_revoked' || status === 404 || status === 410) {
          auth.clearPendingClaim();
        } else if (code === 'guest_claim_blocked' || status === 403) {
          if (!useAuth.getState().claimBlockedNotified) {
            auth.markClaimBlockedNotified();
            toast.show('Your trial products stay saved until the store owner signs in on this phone.', 'info');
          }
        }
        // guest_busy, 5xx, offline: keep the credential and try again next launch.
      }
    })();
  }, [ready, pending, qc, toast]);
}
