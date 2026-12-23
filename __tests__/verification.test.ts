import {
  buildDetailsPatch,
  canSubmitCycle,
  draftFromCycle,
  fieldError,
  flaggedItems,
  formatFieldValue,
  missingItems,
  phaseCopy,
  profileRowCopy,
  renewalAlert,
  summaryCopy,
  summaryNeedsAction,
  verificationPhase,
  type VerificationDraft,
} from '../src/utils/verification';
import type {
  VerificationCycle,
  VerificationDocument,
  VerificationField,
  VerificationState,
} from '../src/types/verification';

const field = (over: Partial<VerificationField> & Pick<VerificationField, 'key'>): VerificationField => ({
  label: over.key,
  required: true,
  value: null,
  review: null,
  editable: true,
  ...over,
});

const doc = (over: Partial<VerificationDocument> & Pick<VerificationDocument, 'kind'>): VerificationDocument => ({
  id: null,
  label: over.kind,
  required: true,
  status: 'missing',
  uploadedAt: null,
  fileUrl: null,
  reviewedAt: null,
  reviewerNote: null,
  editable: true,
  ...over,
});

const cycle = (over: Partial<VerificationCycle> = {}): VerificationCycle => ({
  id: 'cyc_1',
  kind: 'initial',
  status: 'pending',
  dueAt: null,
  gracePeriodEndsAt: null,
  submittedAt: null,
  decidedAt: null,
  decisionReason: null,
  retailerNote: null,
  lastVerifiedAt: null,
  fields: [
    field({ key: 'registered_name', label: 'Registered business name' }),
    field({ key: 'gstin', label: 'GSTIN' }),
    field({ key: 'address', label: 'Store address' }),
  ],
  documents: [doc({ kind: 'gstin_certificate', label: 'GSTIN Certificate' })],
  ...over,
});

const state = (over: Partial<VerificationState> = {}): VerificationState => ({
  verified: false,
  verifiedAt: null,
  requirements: { fields: [], requiredDocs: [], optionalDocs: [] },
  cycle: cycle(),
  lastDecision: null,
  ...over,
});

const emptyDraft = (over: Partial<VerificationDraft> = {}): VerificationDraft => ({
  registered_name: '',
  owner_name: '',
  email: '',
  gstin: '',
  pan: '',
  address: { line: '', pincode: '', stateCode: '', lat: null, lng: null },
  bank: { accountHolder: '', accountNumber: '', ifsc: '' },
  ...over,
});

describe('verificationPhase', () => {
  it.each<[string, Partial<VerificationState>, string]>([
    ['a fresh draft', {}, 'draft'],
    ['a draft after a rejection', { lastDecision: { kind: 'initial', status: 'rejected', reason: 'Blurry', decidedAt: null } }, 'declined'],
    ['a submitted cycle', { cycle: cycle({ status: 'submitted' }) }, 'review'],
    ['a cycle sent back', { cycle: cycle({ status: 'changes_requested' }) }, 'fix'],
    ['an approved store with no open cycle', { verified: true, cycle: null }, 'verified'],
    ['a verified store with a renewal due', { verified: true, cycle: cycle({ kind: 'renewal', status: 'pending' }) }, 'renewal'],
    ['a verified store with an overdue renewal', { verified: true, cycle: cycle({ kind: 'renewal', status: 'overdue' }) }, 'renewal'],
    ['a verified store whose renewal is with the reviewer', { verified: true, cycle: cycle({ kind: 'renewal', status: 'submitted' }) }, 'review'],
    ['a verified store whose renewal was sent back', { verified: true, cycle: cycle({ kind: 'renewal', status: 'changes_requested' }) }, 'fix'],
  ])('%s', (_name, over, expected) => {
    expect(verificationPhase(state(over))).toBe(expected);
  });
});

describe('readiness', () => {
  it('lists everything required that is missing', () => {
    expect(missingItems(cycle())).toEqual(['Registered business name', 'GSTIN', 'Store address', 'GSTIN Certificate']);
  });

  it('counts a field the retailer has typed but not saved yet, since submit saves it first', () => {
    const draft = emptyDraft({ registered_name: 'Sharma Fashions' });
    expect(missingItems(cycle(), draft)).toEqual(['GSTIN', 'Store address', 'GSTIN Certificate']);
  });

  it('does not count typing into a field the server will not let them change', () => {
    const c = cycle({ fields: [field({ key: 'gstin', label: 'GSTIN', editable: false })] });
    expect(missingItems(c, emptyDraft({ gstin: '27ABCDE1234F1Z5' }))).toContain('GSTIN');
  });

  it('is ready when everything required is in and no document is rejected', () => {
    const ready = cycle({
      fields: [field({ key: 'registered_name', value: 'Sharma Fashions' })],
      documents: [doc({ kind: 'gstin_certificate', status: 'pending_review' }), doc({ kind: 'pan_card', status: 'verified' })],
    });
    expect(canSubmitCycle(ready)).toBe(true);
  });

  it('is not ready while a document is rejected, even if the rest is complete', () => {
    const c = cycle({
      fields: [field({ key: 'registered_name', value: 'Sharma Fashions' })],
      documents: [doc({ kind: 'gstin_certificate', status: 'rejected', reviewerNote: 'Blurry' })],
    });
    expect(canSubmitCycle(c)).toBe(false);
  });

  it('does not require optional documents', () => {
    const c = cycle({
      fields: [],
      documents: [doc({ kind: 'gstin_certificate', status: 'verified' }), doc({ kind: 'other', required: false })],
    });
    expect(canSubmitCycle(c)).toBe(true);
  });

  it('collects what the reviewer flagged', () => {
    const c = cycle({
      fields: [
        field({ key: 'gstin', label: 'GSTIN', review: { status: 'needs_change', note: 'Typo' } }),
        field({ key: 'pan', label: 'PAN', review: { status: 'ok' } }),
      ],
      documents: [doc({ kind: 'gstin_certificate', label: 'GSTIN Certificate', status: 'rejected' })],
    });
    expect(flaggedItems(c)).toEqual(['GSTIN', 'GSTIN Certificate']);
  });
});

describe('draftFromCycle', () => {
  it('uses what is saved', () => {
    const d = draftFromCycle(
      cycle({
        fields: [
          field({ key: 'registered_name', value: 'Sharma Fashions' }),
          field({ key: 'address', value: { line: '12 Linking Road', pincode: '400050', stateCode: '27', lat: 19.05, lng: 72.83 } }),
          field({ key: 'bank', value: { accountHolder: 'A', accountNumber: '123456', ifsc: 'HDFC0001234' } }),
        ],
      }),
    );
    expect(d.registered_name).toBe('Sharma Fashions');
    expect(d.address).toEqual({ line: '12 Linking Road', pincode: '400050', stateCode: '27', lat: 19.05, lng: 72.83 });
    expect(d.bank.ifsc).toBe('HDFC0001234');
  });

  it('carries the pin from signup into the address when none is saved yet', () => {
    const d = draftFromCycle(cycle(), { address: 'Bandra West', pincode: '400050', stateCode: '27', lat: 19.05, lng: 72.83 });
    expect(d.address).toEqual({ line: 'Bandra West', pincode: '400050', stateCode: '27', lat: 19.05, lng: 72.83 });
  });

  it('prefers the saved address over the signup pin', () => {
    const c = cycle({ fields: [field({ key: 'address', value: { line: 'Saved', pincode: '110001', stateCode: '07', lat: 28.6, lng: 77.2 } })] });
    expect(draftFromCycle(c, { address: 'Signup', lat: 1, lng: 2 }).address.line).toBe('Saved');
  });
});

describe('fieldError', () => {
  it('treats an empty field as missing, not wrong', () => {
    for (const key of ['registered_name', 'email', 'gstin', 'pan', 'address', 'bank'] as const) {
      expect(fieldError(key, emptyDraft())).toBeNull();
    }
  });

  it('checks the formats the server checks', () => {
    expect(fieldError('gstin', emptyDraft({ gstin: '27ABCDE1234F1Z5' }))).toBeNull();
    expect(fieldError('gstin', emptyDraft({ gstin: '27ABCDE' }))).toMatch(/15 characters/);
    expect(fieldError('pan', emptyDraft({ pan: 'abcde1234f' }))).toBeNull();
    expect(fieldError('pan', emptyDraft({ pan: '12345' }))).toMatch(/PAN/);
    expect(fieldError('email', emptyDraft({ email: 'nope' }))).toMatch(/valid email/);
  });

  it('wants the address pinned, with a pincode and a state', () => {
    const pinned = { line: '12 Linking Road', pincode: '400050', stateCode: '27', lat: 19.05, lng: 72.83 };
    expect(fieldError('address', emptyDraft({ address: pinned }))).toBeNull();
    expect(fieldError('address', emptyDraft({ address: { ...pinned, lat: null, lng: null } }))).toMatch(/pin/i);
    expect(fieldError('address', emptyDraft({ address: { ...pinned, pincode: '4000' } }))).toMatch(/6 digits/);
    expect(fieldError('address', emptyDraft({ address: { ...pinned, line: 'abc' } }))).toMatch(/full address/);
  });

  it('reads the state off the GSTIN when the pin has none', () => {
    const noState = { line: '12 Linking Road', pincode: '400050', stateCode: '', lat: 19.05, lng: 72.83 };
    expect(fieldError('address', emptyDraft({ address: noState }))).toMatch(/state/i);
    expect(fieldError('address', emptyDraft({ address: noState, gstin: '27ABCDE1234F1Z5' }))).toBeNull();
  });

  it('wants a whole bank account once any part is typed', () => {
    expect(fieldError('bank', emptyDraft({ bank: { accountHolder: 'A B', accountNumber: '', ifsc: '' } }))).toMatch(/Account number/);
    expect(fieldError('bank', emptyDraft({ bank: { accountHolder: 'A B', accountNumber: '123456', ifsc: 'bad' } }))).toMatch(/IFSC/);
    expect(fieldError('bank', emptyDraft({ bank: { accountHolder: 'A B', accountNumber: '123456', ifsc: 'hdfc0001234' } }))).toBeNull();
  });
});

describe('buildDetailsPatch', () => {
  it('sends only filled, changed, editable fields, normalised', () => {
    const c = cycle();
    const { patch, errors } = buildDetailsPatch(c, emptyDraft({ registered_name: '  Sharma Fashions ', gstin: '27abcde1234f1z5' }));
    expect(patch).toEqual({ registered_name: 'Sharma Fashions', gstin: '27ABCDE1234F1Z5' });
    expect(errors).toEqual({});
  });

  it('skips a field that has not changed', () => {
    const c = cycle({ fields: [field({ key: 'registered_name', value: 'Sharma Fashions' })] });
    expect(buildDetailsPatch(c, draftFromCycle(c)).patch).toEqual({});
  });

  it('never sends a field the server has locked (approved while others are sent back)', () => {
    const c = cycle({ status: 'changes_requested', fields: [field({ key: 'gstin', value: '27ABCDE1234F1Z5', editable: false })] });
    expect(buildDetailsPatch(c, emptyDraft({ gstin: '29ABCDE1234F1Z5' })).patch).toEqual({});
  });

  it('reports a bad field but still saves the good ones', () => {
    const { patch, errors } = buildDetailsPatch(cycle(), emptyDraft({ registered_name: 'Sharma Fashions', gstin: 'bad' }));
    expect(patch).toEqual({ registered_name: 'Sharma Fashions' });
    expect(errors.gstin).toMatch(/15 characters/);
  });

  it('builds the address with the state from the GSTIN when the pin has none', () => {
    const d = emptyDraft({
      gstin: '27ABCDE1234F1Z5',
      address: { line: ' 12 Linking Road ', pincode: '400050', stateCode: '', lat: 19.05, lng: 72.83 },
    });
    expect(buildDetailsPatch(cycle(), d).patch.address).toEqual({
      line: '12 Linking Road',
      pincode: '400050',
      stateCode: '27',
      lat: 19.05,
      lng: 72.83,
    });
  });
});

describe('copy', () => {
  it('shows the reviewer\'s reason on a declined verification', () => {
    const copy = phaseCopy('declined', state({ lastDecision: { kind: 'initial', status: 'rejected', reason: 'GSTIN does not match', decidedAt: null } }));
    expect(copy.tone).toBe('danger');
    expect(copy.message).toMatch(/GSTIN does not match/);
  });

  it('leads a sent-back verification with the reviewer\'s note', () => {
    const copy = phaseCopy('fix', state({ cycle: cycle({ status: 'changes_requested', decisionReason: 'Photo is blurry.' }) }));
    expect(copy.message).toMatch(/^Photo is blurry\./);
  });

  it('tells an overdue renewal from one that is merely due', () => {
    const overdue = phaseCopy('renewal', state({ verified: true, cycle: cycle({ kind: 'renewal', status: 'overdue' }) }));
    const due = phaseCopy('renewal', state({ verified: true, cycle: cycle({ kind: 'renewal', status: 'pending' }) }));
    expect(overdue.tone).toBe('danger');
    expect(due.tone).toBe('warning');
  });

  it.each([
    ['none', 'Start', 'neutral'],
    ['pending', 'Continue', 'neutral'],
    ['submitted', 'View', 'pending'],
    ['changes_requested', 'Fix now', 'warning'],
    ['rejected', 'See why', 'danger'],
  ])('the Home card for a %s summary says "%s"', (status, cta, tone) => {
    const c = summaryCopy({ status, flagged: 2 });
    expect(c.cta).toBe(cta);
    expect(c.tone).toBe(tone);
  });

  it('counts the flagged items', () => {
    expect(summaryCopy({ status: 'changes_requested', flagged: 1 }).message).toMatch(/1 item needs/);
    expect(summaryCopy({ status: 'changes_requested', flagged: 3 }).message).toMatch(/3 items need/);
  });

  it('flags the Profile row only when something waits on the retailer', () => {
    expect(summaryNeedsAction({ status: 'submitted' })).toBe(false);
    expect(summaryNeedsAction({ status: 'approved' })).toBe(false);
    expect(summaryNeedsAction(null)).toBe(false);
    expect(profileRowCopy({ verified: true, status: 'none', flagged: 0 })).toEqual({ hint: 'Verified', needsAction: false });
    expect(profileRowCopy({ verified: false, status: 'submitted', flagged: 0 })).toEqual({ hint: 'Under review', needsAction: false });
    expect(profileRowCopy({ verified: false, status: 'pending', flagged: 0 }).needsAction).toBe(true);
    expect(profileRowCopy(null)).toEqual({ hint: 'Verify your store', needsAction: true });
  });

  it('raises a Home alert only for a VERIFIED store whose re-verification needs attention', () => {
    expect(renewalAlert({ verified: false, status: 'pending', flagged: 0 })).toBeNull();
    expect(renewalAlert({ verified: true, status: 'none', flagged: 0 })).toBeNull();
    expect(renewalAlert({ verified: true, status: 'submitted', flagged: 0 })).toBeNull();
    expect(renewalAlert({ verified: true, status: 'pending', flagged: 0 })).toMatchObject({ tone: 'warning', text: 'Re-verification due' });
    expect(renewalAlert({ verified: true, status: 'overdue', flagged: 0 })).toMatchObject({ tone: 'danger' });
  });

  it('formats saved values for read-only rows', () => {
    expect(formatFieldValue(null)).toBe('-');
    expect(formatFieldValue('27ABCDE1234F1Z5')).toBe('27ABCDE1234F1Z5');
    expect(formatFieldValue({ line: '12 Linking Road', pincode: '400050', stateCode: '27', lat: 1, lng: 2 })).toBe('12 Linking Road, 400050');
    expect(formatFieldValue({ accountHolder: 'A B', accountNumber: '1234567890', ifsc: 'HDFC0001234' })).toBe('A B · ••••7890 · HDFC0001234');
  });
});
