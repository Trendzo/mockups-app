import { authHttp, normalizeAuthError } from './auth';
import { http, unwrapEnvelope } from './client';
import { useAuth } from '../store/auth';
import type { AuthResult, DeviceSession, Retailer } from '../types/auth';

/**
 * Guest entry: public endpoints that mint a guest workspace (no bearer token). A guest is an
 * ordinary session whose account status is 'guest', so once minted it is stored like any login.
 */

export interface GuestPublicConfig {
  /** The try-before-signup trial is offered. */
  enabled: boolean;
  /** New retailers can sign up at all. */
  signupEnabled: boolean;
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

/** Create a guest workspace on the server and sign this device into it. */
export async function startGuest(): Promise<void> {
  const minted = await call<{ token: string; deviceSession: DeviceSession }>(
    authHttp.post('/auth/retailer/guest'),
  );
  // The mint answers with credentials only; the profile comes from /retailer/me.
  const me = await http.get<{ data: { retailer: Retailer } }>('/retailer/me', {
    headers: { Authorization: `Bearer ${minted.token}` },
  });
  const result: AuthResult = {
    token: minted.token,
    deviceSession: minted.deviceSession,
    retailer: unwrapEnvelope<{ retailer: Retailer }>(me.data).retailer,
  };
  useAuth.getState().setAuth(result);
}

/**
 * A real account that signs in on a device holding a guest workspace takes its drafts over.
 * Authed as the REAL account; the body is the guest's device credential.
 */
export const claimGuest = (cred: DeviceSession) =>
  call<{ moved: number }>(
    http.post('/retailer/guest/claim', { sessionId: cred.id, secret: cred.secret }),
  );
