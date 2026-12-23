/** What the app sends to the auth endpoints: every login asks for a device session; signup carries the proof + guest. */
import { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { authHttp, loginRetailer, loginRetailerOtp, signupRetailer } from '../src/api/auth';

const seen: Array<{ url?: string; body: any }> = [];
let respond: (c: InternalAxiosRequestConfig) => Promise<unknown>;

const ok = (config: InternalAxiosRequestConfig, data: unknown = {}) =>
  Promise.resolve({ status: 200, statusText: '', headers: {}, config, data: { success: true, data } });

beforeEach(() => {
  seen.length = 0;
  respond = (c) => ok(c, { token: 't', retailer: { id: 'r', status: 'active' }, deviceSession: { id: 's', secret: 'x' } });
  authHttp.defaults.adapter = (config: InternalAxiosRequestConfig) => {
    seen.push({ url: config.url, body: config.data ? JSON.parse(config.data as string) : undefined });
    return respond(config) as never;
  };
});

it('asks for a device session on every login', async () => {
  await loginRetailer({ email: ' Owner@Example.com ', password: 'pw' });
  await loginRetailerOtp('otp-token', 'slide');
  expect(seen).toEqual([
    { url: '/auth/retailer/login', body: { email: 'owner@example.com', password: 'pw', deviceSession: true } },
    { url: '/auth/retailer/otp/login', body: { accessToken: 'otp-token', provider: 'slide', deviceSession: true } },
  ]);
});

it('returns the device credential with the login', async () => {
  const result = await loginRetailerOtp('otp-token', 'msg91');
  expect(result.deviceSession).toEqual({ id: 's', secret: 'x' });
});

describe('signupRetailer', () => {
  it('sends only what signup needs: the phone proof, the store name and consent', async () => {
    await signupRetailer({ signupToken: 'proof', storeName: '  Sharma Fashions ' });
    expect(seen[0]).toEqual({
      url: '/auth/retailer/signup',
      body: { signupToken: 'proof', storeName: 'Sharma Fashions', acceptLegal: true },
    });
  });

  it('includes the pinned location when one was picked', async () => {
    const location = { lat: 19.07, lng: 72.87, address: 'Linking Road, Bandra', pincode: '400050', stateCode: '27' };
    await signupRetailer({ signupToken: 'proof', storeName: 'Shop', location });
    expect(seen[0]?.body.location).toEqual(location);
  });

  it('hands the guest workspace over under the names the server expects', async () => {
    await signupRetailer({
      signupToken: 'proof',
      storeName: 'Shop',
      guest: { id: 'sess_guest123', secret: 'g'.repeat(32) },
    });
    expect(seen[0]?.body.guest).toEqual({ sessionId: 'sess_guest123', secret: 'g'.repeat(32) });
  });

  it('surfaces a taken phone as a coded error the screen can route on', async () => {
    respond = (c) =>
      Promise.reject(
        new AxiosError('fail', 'ERR_BAD_REQUEST', c, null, {
          status: 409,
          statusText: '',
          headers: {},
          config: c,
          data: { success: false, error: { code: 'signup_identifier_taken', message: 'taken' } },
        } as never),
      );
    await expect(signupRetailer({ signupToken: 'proof', storeName: 'Shop' })).rejects.toMatchObject({
      code: 'signup_identifier_taken',
      status: 409,
    });
  });
});
