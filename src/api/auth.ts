import axios from 'axios';
import { useSettings } from '../store/settings';
import { useAuth } from '../store/auth';
import { AuthError, AuthResult, LoginInput, SignupInput } from '../types/auth';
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
      | {
          error?: {
            code?: string;
            message?: string;
            details?: {
              applicationId?: string;
              ownerEmail?: string;
              onboardingToken?: string;
              [k: string]: unknown;
            };
          };
        }
      | undefined;
    const e = data?.error;
    if (e?.code || e?.message) {
      // Keep the upload token out of `details` (callers log them). Validation errors carry an
      // ARRAY of field issues, which must stay an array for the forms to highlight fields.
      let details: any = e.details;
      let onboardingToken: unknown;
      if (details && !Array.isArray(details)) {
        ({ onboardingToken, ...details } = details);
      }
      return {
        code: e.code ?? 'error',
        message: friendly(e.code, e.message),
        status,
        detail: onboardingToken ? undefined : detail,
        applicationId: e.details?.applicationId,
        ownerEmail: e.details?.ownerEmail,
        onboardingToken: typeof onboardingToken === 'string' ? onboardingToken : undefined,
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
    case 'application_pending':
      return 'Your application is still under review. You can log in once approved.';
    case 'application_rejected':
      return 'Your application was rejected. Contact support.';
    case 'email_already_taken':
      return 'That email or phone is already registered.';
    case 'validation_error':
      return message || 'Please check the details and try again.';
    case 'guest_limit_reached':
      return 'You have used your free products. Create an account to add more.';
    case 'guest_ai_limit_reached':
      return 'Your free AI runs are used up. Create an account to keep going.';
    case 'guest_signup_required':
      return 'Create an account to use this feature.';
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

export async function loginRetailer(input: LoginInput): Promise<AuthResult> {
  try {
    return await unwrap<AuthResult>(
      authHttp.post('/auth/retailer/login', {
        email: input.email.trim().toLowerCase(),
        password: input.password,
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
 * key, matches the phone to a retailer account, and mints a JWT. Same
 * envelope/shape and error codes as loginRetailer (never creates an account).
 */
export async function loginRetailerOtp(
  accessToken: string,
  provider: OtpProvider,
): Promise<AuthResult> {
  try {
    return await unwrap<AuthResult>(
      authHttp.post('/auth/retailer/otp/login', { accessToken, provider }),
    );
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

/** OTP-verified applicants get a token scoped to uploading review documents. */
export async function createOnboardingSession(
  accessToken: string,
  provider: OtpProvider,
): Promise<string> {
  try {
    const result = await unwrap<{ token: string }>(
      authHttp.post('/auth/retailer/onboarding-session', { accessToken, provider }),
    );
    return result.token;
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

/** Which OTP provider to use (and Slide's public client config). Public, no auth. */
export async function fetchOtpConfig(): Promise<OtpConfig> {
  return unwrap<OtpConfig>(authHttp.get('/auth/otp-config'));
}

export async function signupRetailer(input: SignupInput): Promise<AuthResult> {
  try {
    return await unwrap<AuthResult>(
      authHttp.post('/auth/retailer/signup', {
        email: input.email.trim().toLowerCase(),
        password: input.password,
        legalName: input.legalName.trim(),
        phone: input.phone.trim(),
        gstin: input.gstin.trim().toUpperCase(),
      }),
    );
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

/** Attach the retailer token to protected requests (used by clients that need it). */
export function authHeader(): Record<string, string> {
  const token = useAuth.getState().token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
