/**
 * One session model for guests and real accounts: the device credential, silent renewal on a
 * 401 (single-flight, replay once), what ends a session, the tier prompt, and how a guest
 * hands its workspace over. The network is faked at the axios adapters, so the REAL request /
 * response interceptors run.
 */
import { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { http } from '../src/api/client';
import { authHttp } from '../src/api/auth';
import { renewFailure, renewSession, signOut } from '../src/api/session';
import { startGuest } from '../src/api/guestSession';
import { guestCredential, isGuestSession, useAuth } from '../src/store/auth';
import { promptReasonForCode, useAllowancePrompt } from '../src/store/allowancePrompt';
import type { AuthResult } from '../src/types/auth';

const reply = (config: InternalAxiosRequestConfig, status: number, body: unknown = {}) => {
  const res = { status, statusText: '', headers: {}, config, data: body };
  if (status < 400) return Promise.resolve(res);
  return Promise.reject(new AxiosError('fail', 'ERR_BAD_REQUEST', config, null, res as never));
};
const revoked = (c: InternalAxiosRequestConfig, reason: string) =>
  reply(c, 410, { success: false, error: { code: 'session_revoked', message: 'gone', details: { reason } } });
const tokenReply = (c: InternalAxiosRequestConfig, token: string) => reply(c, 200, { success: true, data: { token } });

type Handler = (c: InternalAxiosRequestConfig) => Promise<unknown>;
let apiScript: Handler[] = [];
let authScript: Handler[] = [];
const apiSeen: Array<{ url?: string; auth?: string }> = [];
const authSeen: Array<{ url?: string; body: any }> = [];

const SESSION = { id: 'sess_12345678', secret: 's'.repeat(32) };
const guest = { id: 'ret_g', status: 'guest' as const, phone: null };
const real = { id: 'ret_r', status: 'active' as const, phone: '+919876543210' };

const signIn = (retailer: AuthResult['retailer'], token = 'old-token', session = SESSION) =>
  useAuth.setState({ token, retailer, session, pendingClaim: null, logoutReason: null });

beforeEach(() => {
  apiScript = [];
  authScript = [];
  apiSeen.length = 0;
  authSeen.length = 0;
  useAuth.setState({
    token: null,
    retailer: null,
    session: null,
    pendingClaim: null,
    claimBlockedNotified: false,
    logoutReason: null,
  });
  useAllowancePrompt.getState().close();
  http.defaults.adapter = (config: InternalAxiosRequestConfig) => {
    apiSeen.push({ url: config.url, auth: config.headers?.Authorization as string | undefined });
    const next = apiScript.shift();
    return (next ? next(config) : reply(config, 200)) as never;
  };
  authHttp.defaults.adapter = (config: InternalAxiosRequestConfig) => {
    authSeen.push({ url: config.url, body: config.data ? JSON.parse(config.data as string) : undefined });
    const next = authScript.shift();
    return (next ? next(config) : reply(config, 200)) as never;
  };
});

describe('renewSession', () => {
  it('shares one renewal between concurrent callers and stores the fresh token', async () => {
    signIn(real);
    authScript = [(c) => tokenReply(c, 'fresh')];
    const results = await Promise.all([renewSession(), renewSession(), renewSession()]);
    expect(results).toEqual(['ok', 'ok', 'ok']);
    expect(authSeen).toHaveLength(1);
    expect(authSeen[0]).toEqual({ url: '/auth/retailer/session', body: { sessionId: SESSION.id, secret: SESSION.secret } });
    expect(useAuth.getState().token).toBe('fresh');
  });

  it('has nothing to renew without a device credential', async () => {
    useAuth.setState({ token: 'legacy', retailer: real, session: null });
    expect(await renewSession()).toBe('ended');
    expect(authSeen).toHaveLength(0);
  });

  it('does not adopt a token minted for a session the user has since left', async () => {
    signIn(real);
    authScript = [
      (c) => {
        useAuth.getState().logout('user'); // signs out while the renewal is in flight
        return tokenReply(c, 'late');
      },
    ];
    await renewSession();
    expect(useAuth.getState().token).toBeNull();
  });

  it('does not stay stuck after a failure', async () => {
    signIn(real);
    authScript = [(c) => reply(c, 503), (c) => tokenReply(c, 'again')];
    expect(await renewSession()).toBe('unreachable');
    expect(await renewSession()).toBe('ok');
  });

  it.each([
    [{ status: 410, details: { reason: 'claimed' } }, 'claimed'],
    [{ status: 410, details: { reason: 'logout' } }, 'ended'],
    [{ status: 410, details: { reason: 'terminated' } }, 'ended'],
    [{ status: 404 }, 'ended'],
    [{ status: 503 }, 'unreachable'],
    [{ code: 'unreachable' }, 'unreachable'],
  ])('reads %j as %s', (failure, expected) => {
    expect(renewFailure(failure)).toBe(expected);
  });
});

describe('http client', () => {
  it('sends the session token', async () => {
    signIn(guest, 'guest-token');
    await http.get('/retailer/listings');
    expect(apiSeen[0]?.auth).toBe('Bearer guest-token');
  });

  it.each([
    ['guest', guest],
    ['a real account', real],
  ])('renews on 401 and replays once with the new token (%s)', async (_n, who) => {
    signIn(who);
    apiScript = [(c) => reply(c, 401)];
    authScript = [(c) => tokenReply(c, 'fresh')];
    const res = await http.get('/retailer/listings');
    expect(res.status).toBe(200);
    expect(apiSeen.map((s) => s.auth)).toEqual(['Bearer old-token', 'Bearer fresh']);
    expect(useAuth.getState().logoutReason).toBeNull();
  });

  it('does not loop when the replay is also a 401: the session ends as expired', async () => {
    signIn(real);
    apiScript = [(c) => reply(c, 401), (c) => reply(c, 401)];
    authScript = [(c) => tokenReply(c, 'fresh')];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(authSeen).toHaveLength(1);
    expect(useAuth.getState().token).toBeNull();
    expect(useAuth.getState().logoutReason).toBe('expired');
  });

  it('shows the "products moved" notice when the guest workspace was claimed', async () => {
    signIn(guest);
    apiScript = [(c) => reply(c, 401)];
    authScript = [(c) => revoked(c, 'claimed')];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(useAuth.getState().token).toBeNull();
    expect(useAuth.getState().logoutReason).toBe('guest_claimed');
  });

  it('signs a revoked real account out as expired', async () => {
    signIn(real);
    apiScript = [(c) => reply(c, 401)];
    authScript = [(c) => revoked(c, 'terminated')];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(useAuth.getState().logoutReason).toBe('expired');
  });

  it('lets a guest the server deleted go quietly, with no "session expired" notice', async () => {
    signIn(guest);
    apiScript = [(c) => reply(c, 401)];
    authScript = [(c) => reply(c, 404, { success: false, error: { code: 'session_not_found', message: 'x' } })];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(useAuth.getState().logoutReason).toBe('user');
  });

  it('keeps the session when the renewal could not reach the server', async () => {
    signIn(real);
    apiScript = [(c) => reply(c, 401)];
    authScript = [(c) => reply(c, 503)];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(useAuth.getState().token).toBe('old-token');
    expect(useAuth.getState().logoutReason).toBeNull();
  });

  it('ends a legacy session with no device credential on a 401', async () => {
    useAuth.setState({ token: 'legacy', retailer: real, session: null });
    apiScript = [(c) => reply(c, 401)];
    await expect(http.get('/retailer/orders')).rejects.toBeTruthy();
    expect(authSeen).toHaveLength(0);
    expect(useAuth.getState().logoutReason).toBe('expired');
  });

  it.each([
    [403, 'signup_required', 'signup'],
    [403, 'verification_required', 'verify'],
    [403, 'allowance_limit_reached', 'limit'],
    [429, 'allowance_ai_limit_reached', 'ai'],
  ])('opens the prompt on a %s %s refusal (any tier)', async (status, code, reason) => {
    signIn(real);
    apiScript = [(c) => reply(c, status, { error: { code } })];
    await expect(http.post('/retailer/listings', {})).rejects.toBeTruthy();
    expect(useAllowancePrompt.getState().reason).toBe(reason);
  });

  it('does not pop the sheet for a passive read (GET) the user did not trigger', async () => {
    signIn(real);
    apiScript = [(c) => reply(c, 403, { error: { code: 'verification_required' } })];
    await expect(http.get('/retailer/orders')).rejects.toBeTruthy();
    expect(useAllowancePrompt.getState().reason).toBeNull();
  });

  it('ignores refusals that are not tier codes', async () => {
    signIn(real);
    apiScript = [(c) => reply(c, 403, { error: { code: 'forbidden' } })];
    await expect(http.post('/retailer/orders/1/accept', {})).rejects.toBeTruthy();
    expect(useAllowancePrompt.getState().reason).toBeNull();
  });
});

describe('promptReasonForCode', () => {
  it('maps only tier refusal codes', () => {
    expect(promptReasonForCode('allowance_limit_reached')).toBe('limit');
    expect(promptReasonForCode('allowance_ai_limit_reached')).toBe('ai');
    expect(promptReasonForCode('signup_required')).toBe('signup');
    expect(promptReasonForCode('verification_required')).toBe('verify');
    expect(promptReasonForCode('guest_limit_reached')).toBeUndefined(); // the retired pre-v2 code
    expect(promptReasonForCode('forbidden')).toBeUndefined();
    expect(promptReasonForCode(undefined)).toBeUndefined();
  });
});

describe('auth store', () => {
  const result = (retailer: AuthResult['retailer'], session?: typeof SESSION): AuthResult => ({
    token: 'new-token',
    retailer,
    ...(session ? { deviceSession: session } : {}),
  });
  const OTHER = { id: 'sess_other999', secret: 'o'.repeat(32) };

  it('a guest that logs in to an existing account keeps its workspace to hand over', () => {
    signIn(guest);
    useAuth.getState().setAuth(result(real, OTHER));
    expect(useAuth.getState()).toMatchObject({ token: 'new-token', session: OTHER, pendingClaim: SESSION });
  });

  it('signup upgrades the guest in place: same credential, nothing left to claim', () => {
    signIn(guest);
    useAuth.getState().setAuth(result(real, SESSION));
    expect(useAuth.getState().pendingClaim).toBeNull();
    expect(useAuth.getState().session).toEqual(SESSION);
    expect(useAuth.getState().retailer?.status).toBe('active');
  });

  it('a plain login has nothing to claim', () => {
    useAuth.getState().setAuth(result(real, OTHER));
    expect(useAuth.getState().pendingClaim).toBeNull();
  });

  it('exposes the guest credential only while acting as a guest', () => {
    signIn(guest);
    expect(isGuestSession()).toBe(true);
    expect(guestCredential()).toEqual(SESSION);
    signIn(real);
    expect(isGuestSession()).toBe(false);
    expect(guestCredential()).toBeUndefined();
  });

  it('logout forgets the credential and any pending claim', () => {
    useAuth.setState({ token: 't', retailer: real, session: SESSION, pendingClaim: OTHER });
    useAuth.getState().logout('expired');
    expect(useAuth.getState()).toMatchObject({ token: null, session: null, pendingClaim: null, logoutReason: 'expired' });
  });
});

describe('signOut', () => {
  it('revokes the device session on the server and clears the local one', async () => {
    signIn(real);
    signOut();
    expect(useAuth.getState().token).toBeNull();
    await new Promise((r) => setTimeout(r, 0)); // the revoke is fire-and-forget
    expect(authSeen[0]).toEqual({ url: '/auth/retailer/logout', body: { sessionId: SESSION.id, secret: SESSION.secret } });
  });

  it('still signs out when the revoke cannot be sent', async () => {
    signIn(real);
    authScript = [(c) => reply(c, 503)];
    signOut();
    expect(useAuth.getState().token).toBeNull();
  });
});

describe('startGuest', () => {
  it('mints a guest workspace and signs this device into it', async () => {
    authScript = [
      (c) =>
        reply(c, 200, { success: true, data: { token: 'g-token', deviceSession: { id: 'sess_guest123', secret: 'g'.repeat(32) } } }),
    ];
    apiScript = [(c) => reply(c, 200, { success: true, data: { retailer: guest } })];
    await startGuest();
    expect(apiSeen[0]).toEqual({ url: '/retailer/me', auth: 'Bearer g-token' });
    expect(useAuth.getState()).toMatchObject({
      token: 'g-token',
      retailer: guest,
      session: { id: 'sess_guest123', secret: 'g'.repeat(32) },
      pendingClaim: null,
    });
    expect(isGuestSession()).toBe(true);
  });
});
