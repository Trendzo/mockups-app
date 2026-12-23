import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { postMultipart, unwrapEnvelope } from './client';
import { normalizeAuthError } from './auth';
import { http, req, retryUnlessClientError } from './request';
import { toFormFile, UploadFile } from '../utils/image';
import type { UploadResult } from '../types/onboarding';
import type {
  VerificationCycle,
  VerificationDetailsPatch,
  VerificationDocKind,
  VerificationState,
} from '../types/verification';

/**
 * Store verification (KYC). One screen drives all of it: it reads GET /retailer/verification,
 * saves the draft as the retailer goes, and submits once everything required is in.
 */

export const VERIFICATION_KEY = ['verification'] as const;

export const getVerification = () => req<VerificationState>(() => http.get('/retailer/verification'));

export const saveVerificationDetails = (patch: VerificationDetailsPatch) =>
  req<VerificationCycle>(() => http.put('/retailer/verification/details', patch));

export const saveVerificationDocument = (kind: VerificationDocKind, url: string) =>
  req<VerificationCycle>(() => http.put(`/retailer/verification/documents/${kind}`, { url }));

export const submitVerification = (note?: string) =>
  req<VerificationCycle>(() => http.post('/retailer/verification/submit', note?.trim() ? { note: note.trim() } : {}));

/** Upload a verification document. KYC files are private and validated server-side (`purpose`). */
export async function uploadVerificationFile(file: UploadFile): Promise<UploadResult> {
  const form = new FormData();
  form.append('file', toFormFile(file) as unknown as Blob);
  try {
    const res = await postMultipart<{ data: UploadResult }>('/uploads?purpose=kyc-document', form);
    return unwrapEnvelope<UploadResult>(res);
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

/** The verification state; polled so a reviewer's decision shows up without a refresh. */
export function useVerification(enabled = true) {
  return useQuery({
    queryKey: VERIFICATION_KEY,
    queryFn: getVerification,
    enabled,
    retry: retryUnlessClientError,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

/** After any write the cycle, the /me summary and (on approval) the tier may all have changed. */
function useRefreshVerification() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: VERIFICATION_KEY }),
      qc.invalidateQueries({ queryKey: ['retailer-me'] }),
    ]);
}

export function useSaveVerificationDetails() {
  const refresh = useRefreshVerification();
  return useMutation({ mutationFn: saveVerificationDetails, onSuccess: refresh });
}

export function useSaveVerificationDocument() {
  const refresh = useRefreshVerification();
  return useMutation({
    mutationFn: ({ kind, url }: { kind: VerificationDocKind; url: string }) => saveVerificationDocument(kind, url),
    onSuccess: refresh,
  });
}

export function useSubmitVerification() {
  const refresh = useRefreshVerification();
  return useMutation({ mutationFn: submitVerification, onSuccess: refresh });
}
