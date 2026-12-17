import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components';
import { claimGuest } from '../api/guest';
import { errorCode } from '../api/request';
import { useGuest } from '../store/guest';
import { plural } from '../utils/format';

/**
 * Login trigger of the guest claim: a real account that signs in on a device holding a guest
 * workspace takes the drafts over. (The other trigger is admin approval, server side.)
 * Runs once per guest per launch, only when the account has a store to receive them.
 *
 * Failure handling keeps the credential whenever a later attempt could still work:
 *  - claimed / gone      -> already moved (or deleted): forget it, silently
 *  - blocked / forbidden -> this account can't take them (staff, terminated): keep + one hint
 *  - busy / network      -> keep; retried on the next launch
 */
export function useGuestClaim(ready: boolean) {
  const guestId = useGuest((s) => s.guestId);
  const secret = useGuest((s) => s.secret);
  const toast = useToast();
  const qc = useQueryClient();
  const attempted = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !guestId || !secret || attempted.current === guestId) return;
    attempted.current = guestId;
    (async () => {
      try {
        const { moved } = await claimGuest({ guestId, secret });
        useGuest.getState().clear();
        void qc.invalidateQueries({ queryKey: ['listings'] });
        void qc.invalidateQueries({ queryKey: ['inventory'] });
        if (moved > 0) {
          toast.show(
            `${plural(moved, 'product')} from your trial ${moved === 1 ? 'is' : 'are'} in your catalogue as ${moved === 1 ? 'a draft' : 'drafts'}`,
            'success',
          );
        }
      } catch (e) {
        const code = errorCode(e);
        const status = (e as { status?: number })?.status;
        if (code === 'guest_claimed' || code === 'guest_not_found') {
          useGuest.getState().clear();
        } else if (code === 'guest_claim_blocked' || status === 403) {
          if (!useGuest.getState().blockedNotified) {
            useGuest.getState().markBlockedNotified();
            toast.show('Your trial products stay saved until the store owner signs in on this phone.', 'info');
          }
        }
        // guest_busy, 5xx, offline: keep the credential and try again next launch.
      }
    })();
  }, [ready, guestId, secret, qc, toast]);
}
