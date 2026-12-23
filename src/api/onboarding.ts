import { getJson, postJson, unwrapEnvelope } from './client';
import { authHttp, normalizeAuthError } from './auth';
import {
  ChangeRequest,
  ChangeRequestInput,
  RetailerMe,
  TermsInfo,
} from '../types/onboarding';

// ---- Appeal thread (suspended/terminated account) ----
export interface AppealMessage {
  id: string;
  storeId: string;
  authorKind: 'admin' | 'retailer' | 'system' | string;
  body: string;
  attachments: string[];
  createdAt: string;
}
export interface AppealThread {
  storeStatus: string;
  canAppeal: boolean;
  messages: AppealMessage[];
}

// ---- Suspend/terminate appeal thread (authed retailer) ----
export async function getAccountAppeal(): Promise<AppealThread> {
  try {
    const res = await getJson<{ data: AppealThread }>('/retailer/account/appeal');
    return unwrapEnvelope<AppealThread>(res);
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

export async function postAccountAppeal(input: {
  body: string;
  attachmentUrls?: string[];
}): Promise<void> {
  try {
    await postJson('/retailer/account/appeal', {
      body: input.body,
      ...(input.attachmentUrls?.length ? { attachmentUrls: input.attachmentUrls } : {}),
    });
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

// ---- C) Post-login profile ----
export async function getRetailerMe(): Promise<RetailerMe> {
  try {
    const res = await getJson<{ data: RetailerMe }>('/retailer/me');
    return unwrapEnvelope<RetailerMe>(res);
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

/**
 * Request business-account closure (owner/manager). Files an admin-reviewed request -
 * nothing is deleted or suspended until an admin approves. On approval the store is
 * suspended and accounts marked `closed` (reversibly). Replaces the old destructive delete.
 */
export async function requestAccountClosure(reason?: string): Promise<void> {
  try {
    await postJson('/retailer/account/close-request', reason ? { reason } : {});
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

/** Request to reopen a CLOSED account (owner/manager). Admin approval restores it to active. */
export async function requestAccountReopen(reason?: string): Promise<void> {
  try {
    await postJson('/retailer/account/reopen-request', reason ? { reason } : {});
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

// ---- C2) Terms & Conditions (legal gate before go-live) ----
export async function getTerms(): Promise<TermsInfo> {
  const res = await getJson<{ data: TermsInfo }>('/retailer/terms');
  console.log('[legal:terms] GET /retailer/terms →', res.data);
  return unwrapEnvelope<TermsInfo>(res);
}

export async function acceptTerms(version: string): Promise<void> {
  const res = await postJson<unknown>('/retailer/terms/accept', { version });
  console.log('[legal:terms] POST /retailer/terms/accept →', res);
}

/** Record a decline (audited); the app then logs the user out. */
export async function declineTerms(version: string): Promise<void> {
  await postJson('/retailer/terms/decline', { version });
}

// ---- C3) Privacy Policy (same legal gate as the T&C — kind='privacy' server-side) ----
export async function getPrivacy(): Promise<TermsInfo> {
  const res = await getJson<{ data: TermsInfo }>('/retailer/privacy');
  console.log('[legal:privacy] GET /retailer/privacy →', res.data);
  return unwrapEnvelope<TermsInfo>(res);
}

export async function acceptPrivacy(version: string): Promise<void> {
  const res = await postJson<unknown>('/retailer/privacy/accept', { version });
  console.log('[legal:privacy] POST /retailer/privacy/accept →', res);
}

/** Record a decline (audited); the app then logs the user out. */
export async function declinePrivacy(version: string): Promise<void> {
  await postJson('/retailer/privacy/decline', { version });
}

/** PUBLIC (no auth) latest-published legal content — works logged-out (signup links). */
export interface PublicLegalDoc {
  kind: 'terms' | 'privacy';
  docName: string;
  version: string;
  label: string;
  shortText: string;
}
export async function getPublicLegal(kind: 'terms' | 'privacy'): Promise<PublicLegalDoc> {
  const res = await authHttp.get<{ data: PublicLegalDoc }>(`/legal/${kind}`);
  return unwrapEnvelope<PublicLegalDoc>(res.data);
}

// ---- E) Change requests ----
export async function createChangeRequest(
  input: ChangeRequestInput,
): Promise<ChangeRequest> {
  try {
    const res = await postJson<{ data: ChangeRequest }>(
      '/retailer/change-requests',
      input,
    );
    return unwrapEnvelope<ChangeRequest>(res);
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

export async function listChangeRequests(): Promise<ChangeRequest[]> {
  try {
    const res = await getJson<{ data: ChangeRequest[] }>(
      '/retailer/change-requests',
    );
    return unwrapEnvelope<ChangeRequest[]>(res);
  } catch (e) {
    throw normalizeAuthError(e);
  }
}
