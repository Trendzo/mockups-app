import { GSTIN_RE, normalizeGstin } from './gstin';
import { stateCodeFromGstin } from './location';
import type {
  AddressValue,
  BankValue,
  VerificationCycle,
  VerificationDetailsPatch,
  VerificationField,
  VerificationFieldKey,
  VerificationFieldValue,
  VerificationState,
} from '../types/verification';

/**
 * Pure logic of the verification screen: which phase the store is in, what is still missing,
 * the editable draft and the patch it saves. Kept out of the component so the rules are tested
 * once and the screen only renders.
 */

// ---- Phase -------------------------------------------------------------------------------

/**
 * Where the store stands, for the screen's banner and which actions it offers.
 *  draft     filling in the first verification (nothing submitted yet)
 *  declined  the last verification was rejected: a fresh draft is open, the reason shown above it
 *  review    submitted, with the reviewer (read-only)
 *  fix       sent back: only the flagged items are editable
 *  renewal   periodic re-check of the documents (store stays verified; due or overdue)
 *  verified  approved, nothing to do
 */
export type VerificationPhase = 'draft' | 'declined' | 'review' | 'fix' | 'renewal' | 'verified';

export function verificationPhase(state: Pick<VerificationState, 'verified' | 'cycle' | 'lastDecision'>): VerificationPhase {
  const { verified, cycle, lastDecision } = state;
  if (cycle?.status === 'submitted') return 'review';
  if (cycle?.status === 'changes_requested') return 'fix';
  if (verified) return cycle ? 'renewal' : 'verified';
  if (cycle?.status === 'approved') return 'verified';
  return lastDecision?.status === 'rejected' ? 'declined' : 'draft';
}

/** The retailer may change and submit in these phases. */
export const isWorkingPhase = (p: VerificationPhase) =>
  p === 'draft' || p === 'declined' || p === 'fix' || p === 'renewal';

// ---- Readiness ---------------------------------------------------------------------------

const hasValue = (v: VerificationFieldValue | null | undefined): boolean => {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim() !== '';
  return true;
};

/**
 * Labels of everything required that is not provided yet (mirrors the server's submit rule).
 * With a `draft`, a field the retailer has typed but not saved yet counts as provided, since
 * submitting saves it first.
 */
export function missingItems(cycle: VerificationCycle, draft?: VerificationDraft): string[] {
  const out: string[] = [];
  for (const f of cycle.fields) {
    const typed = !!draft && f.editable && isFilled(f.key, draft);
    if (f.required && !hasValue(f.value) && !typed) out.push(f.label);
  }
  for (const d of cycle.documents) {
    const ok = d.status === 'pending_review' || d.status === 'verified';
    if (d.required && !ok) out.push(d.label);
  }
  return out;
}

/** Documents or fields the reviewer sent back, so the screen can lead with them. */
export function flaggedItems(cycle: VerificationCycle): string[] {
  return [
    ...cycle.fields.filter((f) => f.review?.status === 'needs_change').map((f) => f.label),
    ...cycle.documents.filter((d) => d.status === 'rejected').map((d) => d.label),
  ];
}

/** May the retailer submit now? Everything required is in, and no document is still rejected. */
export function canSubmitCycle(cycle: VerificationCycle, draft?: VerificationDraft): boolean {
  return missingItems(cycle, draft).length === 0 && !cycle.documents.some((d) => d.status === 'rejected');
}

// ---- Draft -------------------------------------------------------------------------------

export interface AddressDraft {
  line: string;
  pincode: string;
  stateCode: string;
  lat: number | null;
  lng: number | null;
}

/** Everything the form edits, as strings the inputs can hold. */
export interface VerificationDraft {
  registered_name: string;
  owner_name: string;
  email: string;
  gstin: string;
  pan: string;
  address: AddressDraft;
  bank: BankValue;
}

/** What the store already knows from signup, to prefill the address. */
export interface StoreSeed {
  address?: string | null;
  pincode?: string | null;
  stateCode?: string | null;
  lat?: number | null;
  lng?: number | null;
}

const isAddress = (v: VerificationFieldValue | null): v is AddressValue =>
  !!v && typeof v === 'object' && 'line' in v;
const isBank = (v: VerificationFieldValue | null): v is BankValue =>
  !!v && typeof v === 'object' && 'ifsc' in v;

const text = (f: VerificationField | undefined): string =>
  typeof f?.value === 'string' ? f.value : '';

/** The form's starting values: the saved draft, else what signup gave us (the pinned address). */
export function draftFromCycle(cycle: VerificationCycle, store?: StoreSeed | null): VerificationDraft {
  const by = (k: VerificationFieldKey) => cycle.fields.find((f) => f.key === k);
  const addr = by('address')?.value ?? null;
  const bank = by('bank')?.value ?? null;
  const seeded: AddressDraft = {
    line: store?.address ?? '',
    pincode: store?.pincode ?? '',
    stateCode: store?.stateCode ?? '',
    lat: store?.lat ?? null,
    lng: store?.lng ?? null,
  };
  return {
    registered_name: text(by('registered_name')),
    owner_name: text(by('owner_name')),
    email: text(by('email')),
    gstin: text(by('gstin')),
    pan: text(by('pan')),
    address: isAddress(addr) ? { ...addr } : seeded,
    bank: isBank(bank) ? { ...bank } : { accountHolder: '', accountNumber: '', ifsc: '' },
  };
}

// ---- Validation ---------------------------------------------------------------------------

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/** The state code the address will carry: the pin's, else the GSTIN's prefix. */
export const resolveStateCode = (addr: AddressDraft, gstin: string): string =>
  addr.stateCode.trim() || stateCodeFromGstin(gstin) || '';

/** Error text for one field of the draft, or null when it is fine (or still empty). Empty is "missing", not "wrong". */
export function fieldError(key: VerificationFieldKey, d: VerificationDraft): string | null {
  switch (key) {
    case 'registered_name':
    case 'owner_name': {
      const v = d[key].trim();
      return v && v.length < 2 ? 'Enter at least 2 characters' : null;
    }
    case 'email':
      return d.email.trim() && !EMAIL_RE.test(d.email.trim()) ? 'Enter a valid email' : null;
    case 'gstin':
      return d.gstin.trim() && !GSTIN_RE.test(normalizeGstin(d.gstin)) ? 'A GSTIN has 15 characters, e.g. 27ABCDE1234F1Z5' : null;
    case 'pan':
      return d.pan.trim() && !PAN_RE.test(d.pan.trim().toUpperCase()) ? 'PAN looks like ABCDE1234F' : null;
    case 'address': {
      const a = d.address;
      if (!a.line.trim() && !a.pincode.trim() && a.lat == null) return null;
      if (a.line.trim().length < 5) return 'Enter the full address';
      if (!/^\d{6}$/.test(a.pincode.trim())) return 'Pincode must be 6 digits';
      if (a.lat == null || a.lng == null) return 'Drop a pin on the map';
      if (!/^\d{2}$/.test(resolveStateCode(a, d.gstin))) return 'Pick the location on the map so we can read the state';
      return null;
    }
    case 'bank': {
      const b = d.bank;
      if (!b.accountHolder.trim() && !b.accountNumber.trim() && !b.ifsc.trim()) return null;
      if (b.accountHolder.trim().length < 2) return 'Enter the account holder name';
      if (!/^\d{6,20}$/.test(b.accountNumber.trim())) return 'Account number is 6-20 digits';
      if (!IFSC_RE.test(b.ifsc.trim().toUpperCase())) return 'IFSC looks like HDFC0001234';
      return null;
    }
  }
}

const isFilled = (key: VerificationFieldKey, d: VerificationDraft): boolean => {
  switch (key) {
    case 'address':
      return !!(d.address.line.trim() || d.address.pincode.trim() || d.address.lat != null);
    case 'bank':
      return !!(d.bank.accountHolder.trim() || d.bank.accountNumber.trim() || d.bank.ifsc.trim());
    default:
      return d[key].trim() !== '';
  }
};

/** The value to send for a key, normalised the way the server stores it. Assumes `fieldError` passed. */
function valueFor(key: VerificationFieldKey, d: VerificationDraft): VerificationFieldValue {
  switch (key) {
    case 'gstin':
      return normalizeGstin(d.gstin);
    case 'pan':
      return d.pan.trim().toUpperCase();
    case 'address':
      return {
        line: d.address.line.trim(),
        pincode: d.address.pincode.trim(),
        stateCode: resolveStateCode(d.address, d.gstin),
        lat: d.address.lat as number,
        lng: d.address.lng as number,
      };
    case 'bank':
      return {
        accountHolder: d.bank.accountHolder.trim(),
        accountNumber: d.bank.accountNumber.trim(),
        ifsc: d.bank.ifsc.trim().toUpperCase(),
      };
    default:
      return d[key].trim();
  }
}

const sameValue = (a: VerificationFieldValue | null, b: VerificationFieldValue): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

export interface DetailsPatchResult {
  /** Only editable, filled, changed fields. Empty = nothing to save. */
  patch: VerificationDetailsPatch;
  /** Per-field problems; fields with an error are left out of `patch`. */
  errors: Partial<Record<VerificationFieldKey, string>>;
}

/**
 * What to save from the form: just the fields the server lets us edit, that were filled in and
 * differ from what is saved. A field with a problem is reported and skipped, so one typo never
 * blocks saving the rest of the draft.
 */
export function buildDetailsPatch(cycle: VerificationCycle, d: VerificationDraft): DetailsPatchResult {
  const patch: Record<string, VerificationFieldValue> = {};
  const errors: DetailsPatchResult['errors'] = {};
  for (const f of cycle.fields) {
    if (!f.editable || !isFilled(f.key, d)) continue;
    const error = fieldError(f.key, d);
    if (error) {
      errors[f.key] = error;
      continue;
    }
    const next = valueFor(f.key, d);
    if (!sameValue(f.value, next)) patch[f.key] = next;
  }
  return { patch: patch as VerificationDetailsPatch, errors };
}

// ---- Display ------------------------------------------------------------------------------

/** One line for a saved value (read-only rows). */
export function formatFieldValue(v: VerificationFieldValue | null): string {
  if (v == null) return '-';
  if (typeof v === 'string') return v || '-';
  if (isAddress(v)) return `${v.line}, ${v.pincode}`;
  const tail = v.accountNumber.slice(-4);
  return `${v.accountHolder} · ••••${tail} · ${v.ifsc}`;
}

// ---- Copy ---------------------------------------------------------------------------------

export type CopyTone = 'neutral' | 'pending' | 'warning' | 'danger' | 'success';

export interface StatusCopy {
  tone: CopyTone;
  title: string;
  message: string;
}

/** The banner at the top of the verification screen. */
export function phaseCopy(
  phase: VerificationPhase,
  state: Pick<VerificationState, 'cycle' | 'lastDecision'>,
): StatusCopy {
  const { cycle, lastDecision } = state;
  switch (phase) {
    case 'draft':
      return {
        tone: 'neutral',
        title: 'Verify your store',
        message:
          'Add your business details and documents. Your progress is saved as you go, and once approved your store can take orders and get paid.',
      };
    case 'declined':
      return {
        tone: 'danger',
        title: 'Your last verification was declined',
        message: `${lastDecision?.reason?.trim() || 'No reason was given.'} Check the details and documents below, then submit again.`,
      };
    case 'review':
      return {
        tone: 'pending',
        title: 'Under review',
        message: 'We are checking your details. You do not need to do anything; we will let you know.',
      };
    case 'fix': {
      const note = cycle?.decisionReason?.trim();
      return {
        tone: 'warning',
        title: 'Changes needed',
        message: `${note ? `${note} ` : ''}Fix the highlighted items and submit again. The rest stays as approved.`,
      };
    }
    case 'renewal':
      return cycle?.status === 'overdue'
        ? {
            tone: 'danger',
            title: 'Re-verification overdue',
            message: 'Upload your documents now. Your store is paused automatically if this stays overdue.',
          }
        : {
            tone: 'warning',
            title: 'Documents due for re-verification',
            message: 'Upload current copies of the documents below to stay verified.',
          };
    case 'verified':
      return { tone: 'success', title: 'Store verified', message: 'Your store is approved to sell. Nothing more to do.' };
  }
}

/** The compact status card on Home / Profile, from the `/retailer/me` verification summary. */
export function summaryCopy(
  s: { status: string; flagged: number } | null | undefined,
): StatusCopy & { cta: string } {
  switch (s?.status) {
    case 'submitted':
      return {
        tone: 'pending',
        title: 'Verification under review',
        message: 'We will let you know as soon as it is decided.',
        cta: 'View',
      };
    case 'changes_requested':
      return {
        tone: 'warning',
        title: 'Changes needed',
        message: `${s.flagged} ${s.flagged === 1 ? 'item needs' : 'items need'} your attention before we can approve.`,
        cta: 'Fix now',
      };
    case 'rejected':
      return {
        tone: 'danger',
        title: 'Verification declined',
        message: 'See why and submit again.',
        cta: 'See why',
      };
    case 'pending':
      return {
        tone: 'neutral',
        title: 'Verify your store',
        message: 'Add your business details and documents to start selling. It takes a few minutes.',
        cta: 'Continue',
      };
    default:
      return {
        tone: 'neutral',
        title: 'Verify your store',
        message: 'Add your business details and documents to start selling. It takes a few minutes.',
        cta: 'Start',
      };
  }
}

/** A /retailer/me verification summary that still waits on the retailer. */
export const summaryNeedsAction = (s: { status: string } | null | undefined): boolean =>
  s?.status === 'pending' || s?.status === 'overdue' || s?.status === 'rejected' || s?.status === 'changes_requested';

/** The Profile row: one hint line and whether to flag it. */
export function profileRowCopy(s: { verified: boolean; status: string; flagged: number } | null | undefined): {
  hint: string;
  needsAction: boolean;
} {
  const needsAction = summaryNeedsAction(s);
  if (needsAction) return { hint: summaryCopy(s).title, needsAction };
  if (s?.status === 'submitted') return { hint: 'Under review', needsAction };
  return { hint: s?.verified ? 'Verified' : 'Verify your store', needsAction: !s?.verified };
}

/**
 * The Home "needs attention" line for a VERIFIED store (periodic re-verification). An
 * unverified store has the verification card and the banner instead. Null = nothing to show.
 */
export function renewalAlert(
  s: { verified: boolean; status: string; flagged: number } | null | undefined,
): { text: string; hint: string; tone: 'warning' | 'danger' } | null {
  if (!s?.verified || !summaryNeedsAction(s)) return null;
  switch (s.status) {
    case 'overdue':
      return { text: 'Re-verification overdue', hint: 'Submit before the grace period ends', tone: 'danger' };
    case 'changes_requested':
      return { text: 'Verification needs changes', hint: 'Fix the flagged documents and submit again', tone: 'danger' };
    default:
      return { text: 'Re-verification due', hint: 'Upload current copies of your documents', tone: 'warning' };
  }
}
