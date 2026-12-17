import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mintGuest, renewGuestToken } from '../api/guestSession';
import { queryClient } from '../api/queryClient';
import { useAuth } from './auth';

/** Why a guest session could not be renewed. */
export type GuestRenewResult = 'ok' | 'claimed' | 'gone' | 'unreachable';

interface GuestState {
  guestId: string | null;
  secret: string | null;
  token: string | null;
  hydrated: boolean;
  /** The "claim blocked" hint has been shown for this guest. */
  blockedNotified: boolean;
  /** Create a guest workspace on the server and remember its credential. */
  start: () => Promise<void>;
  /** Re-mint the 24h token. Single-flight: concurrent 401s share one request. */
  refresh: () => Promise<GuestRenewResult>;
  markBlockedNotified: () => void;
  /** Forget the guest (claimed into an account, or deleted server-side). */
  clear: () => void;
  _setHydrated: () => void;
}

let inflight: Promise<GuestRenewResult> | null = null;

/**
 * "Try before signup" session. DELIBERATELY separate from `useAuth`: the logged-in branch,
 * /retailer/me, the store gate and the "session expired" logic must never see a guest.
 * The 24h token is silently renewed from {guestId, secret}, so a guest never gets a
 * "session expired" screen. Cleared once the workspace is claimed by a real account.
 */
export const useGuest = create<GuestState>()(
  persist(
    (set, get) => ({
      guestId: null,
      secret: null,
      token: null,
      hydrated: false,
      blockedNotified: false,
      start: async () => {
        const g = await mintGuest();
        // A previous account's cached lists must not show up in the guest's catalogue.
        queryClient.clear();
        set({ guestId: g.guestId, secret: g.secret, token: g.token, blockedNotified: false });
      },
      refresh: () => {
        const { guestId, secret } = get();
        if (!guestId || !secret) return Promise.resolve('gone');
        inflight ??= renewGuestToken({ guestId, secret })
          .then((r): GuestRenewResult => {
            set({ token: r.token });
            return 'ok';
          })
          .catch((e): GuestRenewResult => {
            if (e?.code === 'guest_claimed') return 'claimed';
            if (e?.code === 'guest_not_found') return 'gone';
            return 'unreachable';
          })
          .finally(() => {
            inflight = null;
          });
        return inflight;
      },
      markBlockedNotified: () => set({ blockedNotified: true }),
      clear: () => set({ guestId: null, secret: null, token: null, blockedNotified: false }),
      _setHydrated: () => set({ hydrated: true }),
    }),
    {
      name: 'trendzo.guest.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        guestId: s.guestId,
        secret: s.secret,
        token: s.token,
        blockedNotified: s.blockedNotified,
      }),
      // Flip on success AND error so the app gate can never hang on a splash.
      onRehydrateStorage: () => () => {
        useGuest.setState({ hydrated: true });
      },
    },
  ),
);

/** Acting as a guest = a guest workspace exists and nobody is logged in. */
export const isGuestSession = () => !useAuth.getState().token && !!useGuest.getState().guestId;

export const useIsGuest = () => {
  const loggedIn = useAuth((s) => !!s.token);
  const guestId = useGuest((s) => s.guestId);
  return !loggedIn && !!guestId;
};

/** Spread into a signup payload so the server links this device's guest workspace to it. */
export const guestLink = (): { guest?: { guestId: string; secret: string } } => {
  const { guestId, secret } = useGuest.getState();
  return guestId && secret ? { guest: { guestId, secret } } : {};
};
