import type { AllowancePromptReason } from '../store/allowancePrompt';
import type { RetailerTier } from '../types/onboarding';

/** Where the sheet's main button leads. */
export type PromptTarget = 'Signup' | 'Verification';

export interface PromptCopy {
  title: string;
  body: string;
  primary: { label: string; target: PromptTarget };
  /** Only a guest has an existing account to log in to. */
  showLogin: boolean;
}

const SIGNUP = { label: 'Create your store', target: 'Signup' } as const;
const VERIFY = { label: 'Verify your store', target: 'Verification' } as const;

/**
 * What the "you can't do that yet" sheet says. The same refusal reads differently per tier:
 * a guest is asked to sign up, a signed-up but unverified store is asked to verify. `max` is
 * the product cap of the tier when known.
 */
export function promptCopy(tier: RetailerTier | undefined, reason: AllowancePromptReason, max?: number): PromptCopy {
  if (tier === 'guest') {
    switch (reason) {
      case 'limit':
        return {
          title: max ? `You've added ${max} products` : "You've used your free products",
          body: 'Create your store to add more products. Everything you have made so far stays with you.',
          primary: SIGNUP,
          showLogin: true,
        };
      case 'ai':
        return {
          title: 'Free AI runs used up',
          body: 'Create your store to keep generating photos and listings, or add products by hand.',
          primary: SIGNUP,
          showLogin: true,
        };
      case 'publish':
        return {
          title: 'Create your store to publish',
          body: 'Your product is saved as a draft. Create your store, verify your business, and you can take it live for shoppers near you.',
          primary: SIGNUP,
          showLogin: true,
        };
      default:
        return {
          title: 'This needs a store account',
          body: 'Create your store to use this. Your drafts stay with you.',
          primary: SIGNUP,
          showLogin: true,
        };
    }
  }

  // Signed up, not verified yet (also the safe reading for any tier we could not determine).
  switch (reason) {
    case 'limit':
      return {
        title: max ? `You've added ${max} products` : 'Product limit reached',
        body: 'Stores that are not verified yet can add a limited number of products. Verify your store to lift the limit.',
        primary: VERIFY,
        showLogin: false,
      };
    case 'ai':
      return {
        title: 'AI runs used up',
        body: 'Stores that are not verified yet get a limited number of AI runs. Verify your store to get more, or add products by hand.',
        primary: VERIFY,
        showLogin: false,
      };
    case 'publish':
      return {
        title: 'Verify your store to publish',
        body: 'Your product is saved as a draft. Once your business details are approved you can take it live for shoppers near you.',
        primary: VERIFY,
        showLogin: false,
      };
    default:
      return {
        title: 'Verify your store to continue',
        body: 'This is available once your business details are approved. It only takes a few minutes to submit them.',
        primary: VERIFY,
        showLogin: false,
      };
  }
}
