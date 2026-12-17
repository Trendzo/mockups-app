import { authHttp, normalizeAuthError } from './auth';

/**
 * Public guest-mode endpoints (no bearer token: they MINT or RENEW one). Kept apart from
 * api/guest.ts, which needs the authed `http` client, so the guest store can import this
 * without an import cycle through api/client.ts.
 */

export interface GuestPublicConfig {
  enabled: boolean;
  maxProducts: number;
}

export interface GuestSession {
  guestId: string;
  /** Device credential. Never shown; only ever re-presented to renew the token / claim. */
  secret: string;
  token: string;
}

async function call<T>(p: Promise<{ data: { data: T } }>): Promise<T> {
  try {
    return (await p).data.data;
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

export const getGuestConfig = () =>
  call<GuestPublicConfig>(authHttp.get('/auth/retailer/guest/config'));

export const mintGuest = () =>
  call<GuestSession>(authHttp.post('/auth/retailer/guest'));

/** New 24h token for an existing guest. 404 guest_not_found / 410 guest_claimed when gone. */
export const renewGuestToken = (cred: { guestId: string; secret: string }) =>
  call<{ token: string }>(authHttp.post('/auth/retailer/guest/session', cred));
