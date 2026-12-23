import type { GeoPlace } from '../api/geocode';
import { gstStateCode } from './gstStates';

/**
 * A pinned store location, in the shape the backend takes for signup (`location`) and for the
 * verification address. `pincode` / `stateCode` are only set when they are trustworthy.
 */
export interface PickedLocation {
  lat: number;
  lng: number;
  address: string;
  pincode?: string;
  stateCode?: string;
}

const MAX_ADDRESS = 300;

/** A geocoded place → the location we send. Drops a pincode that is not 6 digits. */
export function placeToLocation(place: GeoPlace, at?: { lat: number; lng: number }): PickedLocation {
  const address = (place.addressLine || place.displayName || '').trim().slice(0, MAX_ADDRESS);
  const pincode = /^\d{6}$/.test(place.pincode.trim()) ? place.pincode.trim() : undefined;
  const stateCode = gstStateCode(place.state);
  return {
    lat: at?.lat ?? place.lat,
    lng: at?.lng ?? place.lng,
    address: address.length >= 3 ? address : 'Pinned location',
    ...(pincode ? { pincode } : {}),
    ...(stateCode ? { stateCode } : {}),
  };
}

/** A GSTIN starts with the 2-digit GST state code, so it can stand in when geocoding has none. */
export function stateCodeFromGstin(gstin?: string | null): string | undefined {
  const code = gstin?.trim().slice(0, 2);
  return code && /^\d{2}$/.test(code) ? code : undefined;
}
