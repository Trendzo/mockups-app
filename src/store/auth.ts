import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthResult, DeviceSession, Retailer } from '../types/auth';
import { queryClient } from '../api/queryClient';

/** Why the session ended - drives whether Login shows a notice. */
export type LogoutReason = 'user' | 'expired' | 'guest_claimed';

interface AuthState {
  token: string | null;
  retailer: Retailer | null;
  /** Device credential of this login; renews `token` silently (api/session.ts). */
  session: DeviceSession | null;
  /**
   * A guest workspace this device still has to hand over: a guest who logged in to an
   * EXISTING account keeps the guest credential until `useGuestClaim` has moved the drafts.
   */
  pendingClaim: DeviceSession | null;
  /** The "claim blocked" hint was shown for the pending claim. */
  claimBlockedNotified: boolean;
  hydrated: boolean;
  /** Set when the last logout was involuntary; cleared once surfaced/replaced. */
  logoutReason: LogoutReason | null;
  setAuth: (result: AuthResult) => void;
  /** Adopt a renewed access token (same session). */
  setToken: (token: string) => void;
  /** Local sign-out only. User-initiated sign-out goes through `signOut` (api/session.ts). */
  logout: (reason?: LogoutReason) => void;
  clearPendingClaim: () => void;
  markClaimBlockedNotified: () => void;
  clearLogoutReason: () => void;
  _setHydrated: () => void;
}

/**
 * The one retailer session: access token + profile + device credential, persisted so the user
 * stays signed in across launches. A guest is just an account whose status is 'guest'; there is
 * no separate guest session.
 *
 * Every app login gets a device credential, and a 401 is answered by renewing the token from it
 * and replaying the request once (api/client.ts). The credential is only ever dropped when the
 * server revokes it, which logs the user out.
 */
export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      retailer: null,
      session: null,
      pendingClaim: null,
      claimBlockedNotified: false,
      hydrated: false,
      logoutReason: null,
      setAuth: (result) => {
        const prev = get();
        const next = result.deviceSession ?? null;
        // A guest that signs in to an EXISTING account leaves its workspace behind (signup
        // upgrades it in place, so the session id is unchanged and nothing is left to claim).
        const wasGuest = prev.retailer?.status === 'guest' ? prev.session : null;
        const pendingClaim = wasGuest && wasGuest.id !== next?.id ? wasGuest : null;
        // Drop any prior account's cached queries before adopting the new session.
        queryClient.clear();
        set({
          token: result.token,
          retailer: result.retailer,
          session: next,
          pendingClaim,
          claimBlockedNotified: false,
          logoutReason: null,
        });
      },
      setToken: (token) => set({ token }),
      logout: (reason: LogoutReason = 'user') => {
        // Clear the query cache so a previous account's /retailer/me (which drives
        // the app gate), verification, etc. can't leak into the next session.
        queryClient.clear();
        set({
          token: null,
          retailer: null,
          session: null,
          pendingClaim: null,
          claimBlockedNotified: false,
          logoutReason: reason,
        });
      },
      clearPendingClaim: () => set({ pendingClaim: null, claimBlockedNotified: false }),
      markClaimBlockedNotified: () => set({ claimBlockedNotified: true }),
      clearLogoutReason: () => set({ logoutReason: null }),
      _setHydrated: () => set({ hydrated: true }),
    }),
    {
      name: 'trendzo.auth.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        token: s.token,
        retailer: s.retailer,
        session: s.session,
        pendingClaim: s.pendingClaim,
        claimBlockedNotified: s.claimBlockedNotified,
      }),
      // Flip `hydrated` on BOTH success and error. On a rehydration failure
      // (corrupt persisted JSON / storage read that rejects) zustand calls this
      // with state===undefined; going through the store instance guarantees the
      // app gate never hangs on a permanent splash.
      onRehydrateStorage: () => () => {
        useAuth.setState({ hydrated: true });
      },
    },
  ),
);

/** Acting as a guest = the signed-in account is a guest workspace. */
export const isGuestSession = () => useAuth.getState().retailer?.status === 'guest';

export const useIsGuest = () => useAuth((s) => s.retailer?.status === 'guest');

/** This device's guest workspace, if it is acting as one: handed to signup so it is upgraded in place. */
export const guestCredential = (): DeviceSession | undefined => {
  const { retailer, session } = useAuth.getState();
  return retailer?.status === 'guest' && session ? session : undefined;
};
