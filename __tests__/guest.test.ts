/**
 * Guest mode client logic: the single-flight token renewal in the guest store, and the HTTP
 * client's guest behaviour (token choice, silent 401 renewal + one retry, "claimed" ending the
 * guest, server refusals opening the prompt). The network is faked at the axios adapter, so
 * the REAL request/response interceptors run.
 */
jest.mock('../src/api/guestSession', () => ({
  mintGuest: jest.fn(),
  renewGuestToken: jest.fn(),
  getGuestConfig: jest.fn(),
}));

import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { http } from '../src/api/client';
import { mintGuest, renewGuestToken } from '../src/api/guestSession';
import { guestLink, isGuestSession, useGuest } from '../src/store/guest';
import { promptReasonForCode, useGuestPrompt } from '../src/store/guestPrompt';
import { useAuth } from '../src/store/auth';

const renew = renewGuestToken as jest.Mock;
const mint = mintGuest as jest.Mock;

const reply = (config: InternalAxiosRequestConfig, status: number, body: unknown = {}) => {
  const res = { status, statusText: '', headers: {}, config, data: body };
  if (status < 400) return Promise.resolve(res);
  return Promise.reject(new AxiosError('fail', 'ERR_BAD_REQUEST', config, null, res as never));
};

const seenAuth: Array<string | undefined> = [];
let script: Array<(c: InternalAxiosRequestConfig) => Promise<unknown>> = [];

beforeEach(() => {
  renew.mockReset();
  mint.mockReset();
  seenAuth.length = 0;
  script = [];
  useAuth.setState({ token: null, retailer: null, logoutReason: null });
  useGuest.setState({ guestId: 'gst_1', secret: 's'.repeat(32), token: 'old-token' });
  useGuestPrompt.getState().close();
  http.defaults.adapter = (config: InternalAxiosRequestConfig) => {
    seenAuth.push(config.headers?.Authorization as string | undefined);
    const next = script.shift();
    return (next ? next(config) : reply(config, 200)) as never;
  };
});

describe('guest store', () => {
  it('shares one renewal between concurrent callers', async () => {
    renew.mockResolvedValue({ token: 'fresh' });
    const [a, b, c] = await Promise.all([
      useGuest.getState().refresh(),
      useGuest.getState().refresh(),
      useGuest.getState().refresh(),
    ]);
    expect([a, b, c]).toEqual(['ok', 'ok', 'ok']);
    expect(renew).toHaveBeenCalledTimes(1);
    expect(useGuest.getState().token).toBe('fresh');
  });

  it.each([
    ['guest_claimed', 'claimed'],
    ['guest_not_found', 'gone'],
    ['unreachable', 'unreachable'],
  ])('maps a %s renewal failure to %s', async (code, expected) => {
    renew.mockRejectedValue({ code });
    expect(await useGuest.getState().refresh()).toBe(expected);
    // A failed renewal must not leave the flight stuck for the next attempt.
    renew.mockResolvedValue({ token: 'again' });
    expect(await useGuest.getState().refresh()).toBe('ok');
  });

  it('start() stores the minted credential; clear() forgets it', async () => {
    useGuest.setState({ guestId: null, secret: null, token: null });
    mint.mockResolvedValue({ guestId: 'gst_9', secret: 'x'.repeat(32), token: 't9' });
    await useGuest.getState().start();
    expect(useGuest.getState()).toMatchObject({ guestId: 'gst_9', token: 't9' });
    expect(guestLink()).toEqual({ guest: { guestId: 'gst_9', secret: 'x'.repeat(32) } });
    useGuest.getState().clear();
    expect(guestLink()).toEqual({});
  });

  it('is only a guest session while nobody is logged in', () => {
    expect(isGuestSession()).toBe(true);
    useAuth.setState({ token: 'real' });
    expect(isGuestSession()).toBe(false);
  });
});

describe('http client as a guest', () => {
  it('sends the guest token, and the real token wins once logged in', async () => {
    await http.get('/retailer/listings');
    useAuth.setState({ token: 'real-token' });
    await http.get('/retailer/listings');
    expect(seenAuth).toEqual(['Bearer old-token', 'Bearer real-token']);
  });

  it('renews on 401 and replays the request once with the new token', async () => {
    renew.mockResolvedValue({ token: 'fresh' });
    script = [(c) => reply(c, 401)];
    const res = await http.get('/retailer/listings');
    expect(res.status).toBe(200);
    expect(seenAuth).toEqual(['Bearer old-token', 'Bearer fresh']);
    expect(useAuth.getState().logoutReason).toBeNull();
  });

  it('does not loop when the replay is also a 401', async () => {
    renew.mockResolvedValue({ token: 'fresh' });
    script = [(c) => reply(c, 401), (c) => reply(c, 401)];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(renew).toHaveBeenCalledTimes(1);
  });

  it('ends the guest and shows the "moved to your account" notice when it was claimed', async () => {
    renew.mockRejectedValue({ code: 'guest_claimed' });
    script = [(c) => reply(c, 401)];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(useGuest.getState().guestId).toBeNull();
    expect(useAuth.getState().logoutReason).toBe('guest_claimed');
  });

  it('forgets a guest the server deleted, with no "session expired" notice', async () => {
    renew.mockRejectedValue({ code: 'guest_not_found' });
    script = [(c) => reply(c, 401)];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(useGuest.getState().guestId).toBeNull();
    expect(useAuth.getState().logoutReason).toBe('user');
  });

  it('keeps the guest when the renewal could not reach the server', async () => {
    renew.mockRejectedValue({ code: 'unreachable' });
    script = [(c) => reply(c, 401)];
    await expect(http.get('/retailer/listings')).rejects.toBeTruthy();
    expect(useGuest.getState().guestId).toBe('gst_1');
  });

  it.each([
    [403, 'guest_limit_reached', 'limit'],
    [429, 'guest_ai_limit_reached', 'ai'],
    [403, 'guest_signup_required', 'signup'],
  ])('opens the prompt on a %s %s refusal', async (status, code, reason) => {
    script = [(c) => reply(c, status, { error: { code } })];
    await expect(http.post('/retailer/listings', {})).rejects.toBeTruthy();
    expect(useGuestPrompt.getState().reason).toBe(reason);
  });

  it('does not pop the sheet for a passive read (GET) the guest did not trigger', async () => {
    script = [(c) => reply(c, 403, { error: { code: 'guest_signup_required' } })];
    await expect(http.get('/retailer/bulk-mockups')).rejects.toBeTruthy();
    expect(useGuestPrompt.getState().reason).toBeNull();
  });

  it('ignores refusals that are not guest codes', async () => {
    script = [(c) => reply(c, 403, { error: { code: 'forbidden' } })];
    await expect(http.get('/retailer/orders')).rejects.toBeTruthy();
    expect(useGuestPrompt.getState().reason).toBeNull();
  });

  it('never opens the guest prompt for a logged-in retailer', async () => {
    useAuth.setState({ token: 'real-token' });
    script = [(c) => reply(c, 403, { error: { code: 'guest_signup_required' } })];
    await expect(http.get('/retailer/orders')).rejects.toBeTruthy();
    expect(useGuestPrompt.getState().reason).toBeNull();
  });
});

describe('promptReasonForCode', () => {
  it('maps only guest refusal codes', () => {
    expect(promptReasonForCode('guest_limit_reached')).toBe('limit');
    expect(promptReasonForCode('guest_ai_limit_reached')).toBe('ai');
    expect(promptReasonForCode('guest_signup_required')).toBe('signup');
    expect(promptReasonForCode('forbidden')).toBeUndefined();
    expect(promptReasonForCode(undefined)).toBeUndefined();
  });
});

// axios is imported for its error class above; keep the symbol referenced for the adapter typing.
void axios;
