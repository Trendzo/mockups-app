import { useCallback, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { reverseGeocode } from '../api/geocode';
import { placeToLocation, PickedLocation } from './location';

// Prefer the Play-Services fused provider ('auto' falls back to LocationManager
// only when Play Services is absent). Without this the library uses the legacy
// Android LocationManager, which — with enableHighAccuracy — waits on a raw GPS
// fix and times out indoors/on emulators, so the button just errors after 15s.
// skipPermissionRequests: we request the Android runtime permission ourselves.
Geolocation.setRNConfiguration({
  skipPermissionRequests: true,
  authorizationLevel: 'whenInUse',
  locationProvider: 'auto',
});

export type Coords = { lat: number; lng: number };

/** One getCurrentPosition call wrapped in a promise. maximumAge accepts a recent
 *  cached fix so a warm provider returns near-instantly instead of waiting for a
 *  fresh satellite/network lock. */
function getPosition(enableHighAccuracy: boolean, timeout: number) {
  return new Promise<Coords>((resolve, reject) => {
    Geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy, timeout, maximumAge: 60000 },
    );
  });
}

/** Thrown when the user declines the permission; callers show their own hint. */
export class LocationPermissionError extends Error {
  constructor() {
    super('Allow location access to detect your position');
    this.name = 'LocationPermissionError';
  }
}

/** Ask for permission (once), then read the device position. */
export async function readCurrentPosition(): Promise<Coords> {
  if (Platform.OS === 'android') {
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, {
      title: 'Location permission',
      message: 'Allow Trendzo to detect your store location.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    });
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) throw new LocationPermissionError();
  } else {
    Geolocation.requestAuthorization();
  }
  // Coarse/network FIRST — it returns in ~1-2s (or instantly from cache) and is precise enough to
  // drop the pin near the store, which the user drags to fine-tune anyway. Only fall back to a
  // slow GPS lock if coarse fails.
  try {
    return await getPosition(false, 8000);
  } catch {
    return getPosition(true, 10000);
  }
}

/**
 * "Use my current location", shared by the map picker, signup and verification.
 *  - `locate()`  the device coordinates (e.g. to centre the map).
 *  - `locateAddress()`  the coordinates reverse-geocoded to a full {@link PickedLocation}.
 * Both reject on failure (a {@link LocationPermissionError} when the permission is declined).
 */
export function useCurrentLocation() {
  const [locating, setLocating] = useState(false);

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setLocating(true);
    try {
      return await fn();
    } finally {
      setLocating(false);
    }
  }, []);

  const locate = useCallback(() => run(readCurrentPosition), [run]);

  const locateAddress = useCallback(
    () =>
      run(async (): Promise<PickedLocation> => {
        const at = await readCurrentPosition();
        // No address for these coordinates, or the lookup failed: the pin is still worth keeping.
        const place = await reverseGeocode(at.lat, at.lng).catch(() => null);
        return place ? placeToLocation(place, at) : { ...at, address: 'Pinned location' };
      }),
    [run],
  );

  return { locating, locate, locateAddress };
}
