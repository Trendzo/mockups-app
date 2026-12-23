import { useEffect } from 'react';
import { create } from 'zustand';
import type { PickedLocation } from '../utils/location';

/**
 * How the map picker hands its result back. The picker publishes once on "Confirm"; the screen
 * that opened it consumes it (see `usePickedLocation`). A store rather than a route param: a
 * param callback is not serializable, and the result must survive the screen being remounted.
 */
interface LocationPickState {
  result: PickedLocation | null;
  publish: (location: PickedLocation) => void;
  clear: () => void;
}

export const useLocationPick = create<LocationPickState>((set) => ({
  result: null,
  publish: (result) => set({ result }),
  clear: () => set({ result: null }),
}));

/** Run `onPicked` once for each location the picker confirms while this screen is mounted. */
export function usePickedLocation(onPicked: (location: PickedLocation) => void) {
  const result = useLocationPick((s) => s.result);
  useEffect(() => {
    if (!result) return;
    useLocationPick.getState().clear();
    onPicked(result);
    // `onPicked` is intentionally not a dependency: it fires per result, not per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
}
