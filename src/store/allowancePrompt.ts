import { create } from 'zustand';

/**
 * Why the "you need an account / a verified store for that" sheet is open. One sheet, driven by
 * the server's own refusal (interceptor in api/client.ts) or by an explicit app action (Publish
 * on the review step). The copy depends on the tier (see AllowancePromptSheet).
 */
export type AllowancePromptReason =
  | 'limit' // hit the product cap of the current tier
  | 'publish' // tried to take a product live
  | 'ai' // free AI runs used up
  | 'signup' // a guest touched something that needs an account
  | 'verify'; // an unverified store touched something that needs an approved verification

interface AllowancePromptState {
  reason: AllowancePromptReason | null;
  open: (reason: AllowancePromptReason) => void;
  close: () => void;
}

export const useAllowancePrompt = create<AllowancePromptState>((set) => ({
  reason: null,
  open: (reason) => set({ reason }),
  close: () => set({ reason: null }),
}));

/** Map a server error code to the sheet reason (undefined = not a tier refusal). */
export function promptReasonForCode(code?: string): AllowancePromptReason | undefined {
  switch (code) {
    case 'allowance_limit_reached':
      return 'limit';
    case 'allowance_ai_limit_reached':
      return 'ai';
    case 'signup_required':
      return 'signup';
    case 'verification_required':
      return 'verify';
    default:
      return undefined;
  }
}
