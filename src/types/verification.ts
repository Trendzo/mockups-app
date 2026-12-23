/**
 * Store verification (KYC): the "verify later" step of onboarding. Mirrors the backend's one wire
 * shape (`GET /retailer/verification`), the same one admins review.
 */

export type VerificationFieldKey =
  | 'registered_name'
  | 'owner_name'
  | 'email'
  | 'gstin'
  | 'pan'
  | 'address'
  | 'bank';

export type VerificationDocKind =
  | 'gstin_certificate'
  | 'pan_card'
  | 'address_proof'
  | 'cancelled_cheque'
  | 'shop_act_license'
  | 'storefront_photo'
  | 'other';

export type VerificationStatus =
  | 'pending' // the retailer is filling it in (a draft)
  | 'submitted' // with the reviewer
  | 'changes_requested' // sent back: only the flagged items are editable
  | 'approved'
  | 'rejected'
  | 'overdue'; // renewal past its due date

export type VerificationDocStatus = 'missing' | 'pending_review' | 'verified' | 'rejected';

export interface AddressValue {
  line: string;
  pincode: string;
  stateCode: string;
  lat: number;
  lng: number;
}

export interface BankValue {
  accountHolder: string;
  accountNumber: string;
  ifsc: string;
}

export type VerificationFieldValue = string | AddressValue | BankValue;

/** The reviewer's verdict on one field. */
export interface FieldReview {
  status: 'ok' | 'needs_change';
  note?: string;
}

export interface VerificationField {
  key: VerificationFieldKey;
  label: string;
  required: boolean;
  value: VerificationFieldValue | null;
  review: FieldReview | null;
  /** Server-decided: whether this field may be changed right now. */
  editable: boolean;
}

export interface VerificationDocument {
  /** Null until something is uploaded for this slot. */
  id: string | null;
  kind: VerificationDocKind;
  label: string;
  required: boolean;
  status: VerificationDocStatus;
  uploadedAt: string | null;
  fileUrl: string | null;
  reviewedAt: string | null;
  /** Why THIS document was rejected. Re-upload just this one to clear it. */
  reviewerNote: string | null;
  editable: boolean;
}

export interface VerificationCycle {
  id: string;
  kind: 'initial' | 'renewal';
  status: VerificationStatus;
  dueAt: string | null;
  gracePeriodEndsAt: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  /** The reviewer's covering note when the cycle was sent back or declined. */
  decisionReason: string | null;
  retailerNote: string | null;
  lastVerifiedAt: string | null;
  /** Business details: initial verifications only (renewals re-check documents). */
  fields: VerificationField[];
  documents: VerificationDocument[];
}

export interface VerificationRequirements {
  fields: { key: VerificationFieldKey; label: string }[];
  requiredDocs: { kind: VerificationDocKind; label: string }[];
  optionalDocs: { kind: VerificationDocKind; label: string }[];
}

/** The most recent final decision, so a declined store still sees why after a fresh draft opens. */
export interface LastDecision {
  kind: 'initial' | 'renewal';
  status: VerificationStatus;
  reason: string | null;
  decidedAt: string | null;
}

/** GET /retailer/verification. */
export interface VerificationState {
  verified: boolean;
  verifiedAt: string | null;
  requirements: VerificationRequirements;
  cycle: VerificationCycle | null;
  lastDecision: LastDecision | null;
}

/** Details the retailer can save as a draft (PUT /retailer/verification/details). */
export type VerificationDetailsPatch = Partial<{
  registered_name: string;
  owner_name: string;
  email: string;
  gstin: string;
  pan: string;
  address: AddressValue;
  bank: BankValue;
}>;
