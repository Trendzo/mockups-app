import axios from 'axios';
import { useSettings } from '../store/settings';
import { useAuth } from '../store/auth';
import { AuthError, AuthResult, DeviceSession, LoginInput } from '../types/auth';
import type { OtpConfig, OtpProvider } from '../services/otp';

/**
 * Auth client for the closetx retailer backend. Separate base URL from the
 * mockups API (Dev Settings → "Auth base URL"). Responses use the envelope
 * { success, data } | { success:false, error:{ code, message, details } }.
 */
export const authHttp = axios.create({ timeout: 20000 });

authHttp.interceptors.request.use(config => {
  config.baseURL = useSettings.getState().authBaseUrl;
  return config;
});

/** Turn any failure into a normalized AuthError. */
export function normalizeAuthError(err: unknown): AuthError {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    // Keep the raw server body so callers can show the real cause of a 500.
    const detail = rawBody(err.response?.data);
    const data = err.response?.data as
      | { error?: { code?: string; message?: string; details?: unknown } }
      | undefined;
    const e = data?.error;
    if (e?.code || e?.message) {
      // Keep the signup token out of `details` (callers log them). Validation errors carry an
      // ARRAY of field issues, which must stay an array for the forms to highlight fields.
      let details: any = e.details;
      let signupToken: unknown;
      if (details && typeof details === 'object' && !Array.isArray(details)) {
        ({ signupToken, ...details } = details);
      }
      return {
        code: e.code ?? 'error',
        message: friendly(e.code, e.message),
        status,
        detail: signupToken ? undefined : detail,
        signupToken: typeof signupToken === 'string' ? signupToken : undefined,
        details,
      };
    }
    if (!err.response) {
      return {
        code: 'unreachable',
        message:
          "Can't reach the auth server. Check the Auth base URL in Dev Settings.",
        status,
      };
    }
    return { code: 'error', message: `Request failed (${status}).`, status, detail };
  }
  if (err instanceof Error) return { code: 'error', message: err.message };
  return { code: 'error', message: 'Unexpected error.' };
}

/** Stringify a server error body (truncated) so it can be shown/logged safely. */
function rawBody(data: unknown): string | undefined {
  if (data == null) return undefined;
  try {
    const s = typeof data === 'string' ? data : JSON.stringify(data);
    return s.length > 600 ? `${s.slice(0, 600)}…` : s;
  } catch {
    return undefined;
  }
}

function friendly(code?: string, message?: string): string {
  switch (code) {
    case 'invalid_credentials':
      return 'Incorrect email or password.';
    case 'signup_identifier_taken':
      return 'An account with this phone number already exists. Please log in.';
    case 'signup_disabled':
      return 'New signups are paused right now. Please try again later.';
    case 'validation_error':
      return message || 'Please check the details and try again.';
    case 'allowance_limit_reached':
      return 'You have reached the limit for now. Verify your store to add more.';
    case 'allowance_ai_limit_reached':
      return 'Your free AI runs are used up for now.';
    case 'signup_required':
      return 'Sign up to use this feature.';
    case 'verification_required':
      return 'Verify your store to use this feature.';
    case 'guest_mode_disabled':
      return 'Trying the app without an account is not available right now.';
    default:
      return message || 'Something went wrong.';
  }
}

async function unwrap<T>(
  promise: Promise<{ data: { success: boolean; data: T } }>,
): Promise<T> {
  const res = await promise;
  return res.data.data;
}

/** Every app login asks for a device credential so the token can be renewed silently. */
export async function loginRetailer(input: LoginInput): Promise<AuthResult> {
  try {
    return await unwrap<AuthResult>(
      authHttp.post('/auth/retailer/login', {
        email: input.email.trim().toLowerCase(),
        password: input.password,
        deviceSession: true,
      }),
    );
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

/**
 * Retailer phone-OTP login. The client verifies the OTP with the active provider
 * (MSG91 or Slide, see services/otp), then posts the resulting access token and
 * the provider tag here; the backend re-verifies it with the provider's secret
 * key, matches the phone to a retailer account, and mints a JWT. An unknown phone
 * is a 401 `invalid_credentials` carrying `signupToken` (never creates an account here).
 */
export async function loginRetailerOtp(
  accessToken: string,
  provider: OtpProvider,
): Promise<AuthResult> {
  try {
    return await unwrap<AuthResult>(
      authHttp.post('/auth/retailer/otp/login', { accessToken, provider, deviceSession: true }),
    );
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

export interface SignupInput {
  /** From the unknown-phone OTP login; proves the phone, so no second OTP. */
  signupToken: string;
  storeName: string;
  /** Optional pin from the map picker. */
  location?: { lat: number; lng: number; address: string; pincode?: string; stateCode?: string };
  /** The device's guest workspace, upgraded in place so its drafts stay where they are. */
  guest?: DeviceSession;
}

/** Phone signup: store name (+ optional location) → an account and store, usable straight away. */
export async function signupRetailer(input: SignupInput): Promise<AuthResult> {
  try {
    return await unwrap<AuthResult>(
      authHttp.post('/auth/retailer/signup', {
        signupToken: input.signupToken,
        storeName: input.storeName.trim(),
        acceptLegal: true,
        ...(input.location ? { location: input.location } : {}),
        ...(input.guest ? { guest: { sessionId: input.guest.id, secret: input.guest.secret } } : {}),
      }),
    );
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

/** Which OTP provider to use (and Slide's public client config). Public, no auth. */
export async function fetchOtpConfig(): Promise<OtpConfig> {
  return unwrap<OtpConfig>(authHttp.get('/auth/otp-config'));
}

/** Attach the retailer token to protected requests (used by clients that need it). */
export function authHeader(): Record<string, string> {
  const token = useAuth.getState().token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
