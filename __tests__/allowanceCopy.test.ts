import { promptCopy } from '../src/utils/allowanceCopy';
import type { AllowancePromptReason } from '../src/store/allowancePrompt';

const REASONS: AllowancePromptReason[] = ['limit', 'ai', 'publish', 'signup', 'verify'];

describe('promptCopy', () => {
  it('asks a guest to sign up, whatever stopped them, and offers login', () => {
    for (const reason of REASONS) {
      const c = promptCopy('guest', reason, 5);
      expect(c.primary).toEqual({ label: 'Create your store', target: 'Signup' });
      expect(c.showLogin).toBe(true);
    }
  });

  it('asks an unverified store to verify, and never offers login', () => {
    for (const reason of REASONS) {
      const c = promptCopy('unverified', reason, 20);
      expect(c.primary).toEqual({ label: 'Verify your store', target: 'Verification' });
      expect(c.showLogin).toBe(false);
    }
  });

  it('reads an unknown tier safely as unverified (never asks a signed-up store to sign up again)', () => {
    expect(promptCopy(undefined, 'limit').primary.target).toBe('Verification');
    expect(promptCopy('verified', 'verify').primary.target).toBe('Verification');
  });

  it('names the cap when it is known', () => {
    expect(promptCopy('guest', 'limit', 5).title).toBe("You've added 5 products");
    expect(promptCopy('unverified', 'limit', 20).title).toBe("You've added 20 products");
    expect(promptCopy('guest', 'limit').title).toBe("You've used your free products");
  });

  it('says publishing needs the next step for each tier', () => {
    expect(promptCopy('guest', 'publish').title).toMatch(/create your store/i);
    expect(promptCopy('unverified', 'publish').title).toMatch(/verify your store/i);
  });
});
