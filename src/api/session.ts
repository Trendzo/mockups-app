import { authHttp, normalizeAuthError } from './auth';
import { useAuth, LogoutReason } from '../store/auth';
import type { DeviceSession } from '../types/auth';

/**
 * Device-session plumbing. Kept apart from api/client.ts (which calls it on a 401) and built on
 * `authHttp`, so there is no import cycle and a renewal can never trigger the 401 handler itself.
 */

/** What became of a renewal attempt. */
export type RenewResult =
  /** A fresh token is in the store: replay the request. */
  | 'ok'
  /** The device was claimed into another account (the guest's drafts moved). */
  | 'claimed'
  /** The server revoked or no longer knows this session. */
  | 'ended'
  /** Network / server trouble: the session may still be fine, so do not sign out. */
  | 'unreachable';

let inflight: Promise<RenewResult> | null = null;

/** Pure: how a failed renewal should be read. Exported for tests. */
export function renewFailure(error: { code?: string; status?: number; details?: Record<string, unknown> }): RenewResult {
  if (error.status === 410 && error.details?.reason === 'claimed') return 'claimed';
  if (error.status === 404 || error.status === 410) return 'ended';
  return 'unreachable';
}

/** Mint a fresh access token from the device credential. Single-flight: concurrent 401s share one call. */
export function renewSession(): Promise<RenewResult> {
  const session = useAuth.getState().session;
  if (!session) return Promise.resolve('ended');
  inflight ??= authHttp
    .post<{ data: { token: string } }>('/auth/retailer/session', { sessionId: session.id, secret: session.secret })
    .then((res): RenewResult => {
      // Only adopt the token if the user is still on the session it was minted for.
      if (useAuth.getState().session?.id === session.id) useAuth.getState().setToken(res.data.data.token);
      return 'ok';
    })
    .catch((e) => renewFailure(normalizeAuthError(e)))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Tell the server this device is done with its session (best effort: local sign-out never waits on it). */
export async function revokeSession(session: DeviceSession): Promise<void> {
  try {
    await authHttp.post('/auth/retailer/logout', { sessionId: session.id, secret: session.secret });
  } catch {
    // Already revoked, or offline: the credential is dropped locally either way.
  }
}

/** User-initiated sign-out: revoke the device credential, then clear the local session. */
export function signOut(reason: LogoutReason = 'user'): void {
  const session = useAuth.getState().session;
  if (session) void revokeSession(session);
  useAuth.getState().logout(reason);
}
