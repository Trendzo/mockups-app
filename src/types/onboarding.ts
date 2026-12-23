/**
 * The signed-in retailer's profile (`/retailer/me`), account terms and change requests.
 * closetx backend, envelope { success, data } | { success:false, error }.
 * Verification (KYC) lives in types/verification.ts.
 */
import type { Retailer } from './auth';
import type { VerificationStatus } from './verification';

// ---- Enums ----
export type AccountStatus = Retailer['status'];
export type StoreStatus = 'onboarding' | 'active' | 'paused' | 'suspended' | 'terminated';
export type ChangeRequestField =
  | 'legal_name'
  | 'address'
  | 'bank_account'
  | 'gstin'
  | 'pos_billing_activation'
  | 'account_deletion'
  | 'account_reopen';
export type ChangeRequestStatus = 'pending' | 'under_review' | 'approved' | 'rejected';

/** Result of POST /uploads (any file, ≤25MB). */
export interface UploadResult {
  url: string;
  publicId: string;
  format?: string;
  bytes?: number;
  width?: number;
  height?: number;
}

export type GstScheme = 'regular' | 'composition';
/** While paused: 'visible' keeps listings browsable (checkout off), 'hidden' hides them. */
export type PauseVisibility = 'visible' | 'hidden';

/**
 * What the account may do. Derived by the server from the data, never stored:
 * guest (no identity) → unverified (signed up, store not yet approved) → verified (may sell).
 */
export type RetailerTier = 'guest' | 'unverified' | 'verified';

/** One meter of an allowance. */
export interface AllowanceMeter {
  used: number;
  limit: number;
}

/** Spent against the tier's admin-set limits. Null for a verified store. */
export interface Allowance {
  tier: RetailerTier;
  products: AllowanceMeter;
  mockups: AllowanceMeter;
  chatTurns: AllowanceMeter;
  voiceNotes: AllowanceMeter;
  uploads: AllowanceMeter;
}

/** `/retailer/me` → verification: where the store stands, for banners and cards. */
export interface VerificationSummary {
  verified: boolean;
  /** 'none' = no cycle exists yet. */
  status: VerificationStatus | 'none';
  kind: 'initial' | 'renewal' | null;
  /** Items the reviewer sent back (fields + documents). */
  flagged: number;
  dueAt: string | null;
}

/** `/retailer/me` → store. The single source for store settings (there's no GET /retailer/store). */
export interface Store {
  id: string;
  name?: string;
  legalName?: string;
  /** The name on the registration, once verification supplies it. */
  registeredName?: string | null;
  status: StoreStatus;
  /** Set when verification was approved: the store may sell. Null until then. */
  verifiedAt?: string | null;
  /** Retailer self-serve online/offline toggle. Future ISO timestamp while
   *  offline (store auto-reopens then); null/absent = online, accepting orders. */
  orderPauseUntil?: string | null;
  /** "Auto-accept orders": new orders are accepted by the platform on arrival. */
  autoAcceptOrders?: boolean;
  gstin?: string | null;
  gstScheme?: GstScheme | null;
  /** 2-digit GST state code (place of supply). */
  stateCode?: string | null;
  /** One free-text line; changes go through a change request once verified. */
  address?: string | null;
  pincode?: string | null;
  lat?: number | null;
  lng?: number | null;
  contactPhone?: string | null;
  managerName?: string | null;
  galleryImageUrls?: string[] | null;
  /** Basis points (1000 = 10%). */
  platformFeeBp?: number;
  /** 0 → set on approval. */
  payoutCadenceDays?: number;
  pauseReason?: string | null;
  pauseVisibility?: PauseVisibility | null;
  pauseUntil?: string | null;
  /** 'account_closed_by_owner' when an approved closure suspended it. */
  suspendReason?: string | null;
  /** Counter billing switched on by Trendzo (via a change request). */
  posBillingEnabled?: boolean;
}

export interface RetailerMe {
  tier: RetailerTier;
  verification: VerificationSummary | null;
  allowance: Allowance | null;
  retailer: Retailer & { suspendReason?: string | null };
  store: Store | null;
  termsAcceptanceRequired?: boolean;
  currentTermsVersion?: string;
  privacyAcceptanceRequired?: boolean;
  currentPrivacyVersion?: string;
  /** In-flight account-lifecycle request (closure or reopen) awaiting admin review. */
  pendingAccountRequest?: 'account_deletion' | 'account_reopen' | null;
}

export interface TermsInfo {
  version: string;
  shortText: string;
  acceptedAt: string | null;
}

// ---- Change requests ----
export interface ChangeRequestInput {
  field: ChangeRequestField;
  currentValue?: string; // no longer collected in-app; admin sees the current value
  requestedValue: string;
  reason: string;
  evidenceUrl?: string;
}

export interface ChangeRequest {
  id: string;
  field: ChangeRequestField;
  currentValue?: string;
  requestedValue?: string;
  reason?: string;
  status: ChangeRequestStatus;
  createdAt?: string;
  submittedAt?: string;
  decisionNote?: string | null;
  evidenceUrl?: string | null;
}
