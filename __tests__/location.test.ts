import { placeToLocation, stateCodeFromGstin } from '../src/utils/location';
import type { GeoPlace } from '../src/api/geocode';

const place = (over: Partial<GeoPlace> = {}): GeoPlace => ({
  lat: 19.0596,
  lng: 72.8295,
  displayName: 'Linking Road, Bandra West, Mumbai, Maharashtra, 400050, India',
  addressLine: '12 Linking Road, Bandra West',
  pincode: '400050',
  city: 'Mumbai',
  state: 'Maharashtra',
  ...over,
});

describe('placeToLocation', () => {
  it('maps a geocoded place to the shape the server takes', () => {
    expect(placeToLocation(place())).toEqual({
      lat: 19.0596,
      lng: 72.8295,
      address: '12 Linking Road, Bandra West',
      pincode: '400050',
      stateCode: '27',
    });
  });

  it('pins at the map centre when given one, not at the geocoder\'s nearest address', () => {
    const loc = placeToLocation(place(), { lat: 19.06, lng: 72.83 });
    expect([loc.lat, loc.lng]).toEqual([19.06, 72.83]);
  });

  it('leaves out a pincode or state it cannot trust, rather than sending a wrong one', () => {
    const loc = placeToLocation(place({ pincode: '40005', state: 'Atlantis' }));
    expect(loc).not.toHaveProperty('pincode');
    expect(loc).not.toHaveProperty('stateCode');
  });

  it('falls back to the full display name, then to a placeholder, so the address is always valid', () => {
    expect(placeToLocation(place({ addressLine: '' })).address).toBe(place().displayName.slice(0, 300));
    expect(placeToLocation(place({ addressLine: '', displayName: '' })).address).toBe('Pinned location');
  });

  it('caps a very long address at the server limit', () => {
    expect(placeToLocation(place({ addressLine: 'x'.repeat(500) })).address).toHaveLength(300);
  });
});

describe('stateCodeFromGstin', () => {
  it('reads the 2-digit state code off a GSTIN', () => {
    expect(stateCodeFromGstin('27ABCDE1234F1Z5')).toBe('27');
    expect(stateCodeFromGstin(' 07ABCDE1234F1Z5')).toBe('07');
  });
  it('is undefined for anything else', () => {
    expect(stateCodeFromGstin('ABCDE1234F')).toBeUndefined();
    expect(stateCodeFromGstin('')).toBeUndefined();
    expect(stateCodeFromGstin(null)).toBeUndefined();
  });
});
