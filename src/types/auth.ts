/** Retailer auth (closetx backend). Envelope: { success, data } | { success:false, error }. */

/**
 * 'guest' = a try-before-signup workspace (no identity). 'active' = a real account; whether its
 * store may sell is the store's `verifiedAt`, not the account's status.
 */
export type RetailerStatus = 'guest' | 'active' | 'terminated' | 'closed';
export type RetailerSubRole = 'owner' | 'manager' | 'staff' | 'delivery_agent';

export interface Retailer {
  id: string; // ret_...
  /** Absent until the owner adds one during verification (phone is the sign-in identity). */
  email?: string | null;
  legalName?: string | null;
  phone?: string | null;
  status: RetailerStatus;
  storeId?: string; // str_...
  subRole?: RetailerSubRole;
}

/** The device credential: renews the access token silently (see api/session.ts). */
export interface DeviceSession {
  id: string;
  secret: string;
}

export interface AuthResult {
  token: string;
  retailer: Retailer;
  /** Present when the request asked for one (every app login does). */
  deviceSession?: DeviceSession;
}

export interface LoginInput {
  email: string;
  password: string;
}

/** Normalized auth error surfaced to the UI. */
export interface AuthError {
  code: string; // e.g. invalid_credentials, signup_identifier_taken, validation_error
  message: string;
  status?: number;
  detail?: string; // raw server response body (for debugging server errors)
  /**
   * Proof of a verified, unregistered phone. An unknown-number OTP login answers 401
   * `invalid_credentials` with this; the signup call needs it (no second OTP). Kept out of
   * `details` so callers that log details never print it.
   */
  signupToken?: string;
  // Full structured `error.details` from the envelope (e.g. the per-field taken
  // flags on a signup_identifier_taken collision, or `reason` on session_revoked).
  // Untyped grab-bag by design.
  details?: Record<string, unknown>;
}
