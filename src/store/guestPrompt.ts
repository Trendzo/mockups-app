import { create } from 'zustand';

/**
 * Why the "create an account" sheet is open. One sheet, driven by the server's own refusal
 * (interceptor in api/client.ts) or by an explicit app action (Publish on the review step).
 */
export type GuestPromptReason =
  | 'limit' // hit the free-product cap
  | 'publish' // tried to take a product live
  | 'ai' // free AI runs used up
  | 'signup'; // anything else that needs an account

interface GuestPromptState {
  reason: GuestPromptReason | null;
  open: (reason: GuestPromptReason) => void;
  close: () => void;
}

export const useGuestPrompt = create<GuestPromptState>((set) => ({
  reason: null,
  open: (reason) => set({ reason }),
  close: () => set({ reason: null }),
}));

/** Map a server error code to the sheet reason (undefined = not a guest refusal). */
export function promptReasonForCode(code?: string): GuestPromptReason | undefined {
  switch (code) {
    case 'guest_limit_reached':
      return 'limit';
    case 'guest_ai_limit_reached':
      return 'ai';
    case 'guest_signup_required':
      return 'signup';
    default:
      return undefined;
  }
}
