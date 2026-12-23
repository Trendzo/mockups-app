import React from 'react';
import { Banner } from './Banner';
import { useRetailerMe } from '../api/onboardingHooks';
import { summaryCopy } from '../utils/verification';

/**
 * Where the store stands on verification, with the one action that moves it on. Driven by the
 * `/retailer/me` summary, so it needs no extra request. Shown on the unverified store's Home.
 */
export function VerificationCard({ onOpen }: { onOpen: () => void }) {
  const me = useRetailerMe();
  const copy = summaryCopy(me.data?.verification);
  return <Banner tone={copy.tone} title={copy.title} message={copy.message} actionLabel={copy.cta} onAction={onOpen} />;
}
