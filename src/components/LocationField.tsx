import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { PrimaryButton } from './PrimaryButton';
import { useToast } from './Toast';
import type { PickedLocation } from '../utils/location';
import { LocationPermissionError, useCurrentLocation } from '../utils/useCurrentLocation';
import { colors, radii, spacing } from '../theme/theme';

interface Props {
  label?: string;
  hint?: string;
  value: PickedLocation | null;
  onChange: (location: PickedLocation | null) => void;
  /** Open the map picker; the result comes back through `usePickedLocation`. */
  onPickOnMap: () => void;
  /** Allow removing the location again (signup: it is optional). */
  clearable?: boolean;
  disabled?: boolean;
}

/**
 * "Where is your store": use the device location, or drop a pin on the map. Shared by signup
 * (optional) and verification (the address pin). The map picker publishes through
 * store/locationPick; the screen hosting this field listens with `usePickedLocation`.
 */
export function LocationField({ label = 'Store location', hint, value, onChange, onPickOnMap, clearable, disabled }: Props) {
  const toast = useToast();
  const { locating, locateAddress } = useCurrentLocation();

  const useMyLocation = async () => {
    try {
      onChange(await locateAddress());
    } catch (e) {
      toast.show(
        e instanceof LocationPermissionError
          ? e.message
          : 'Could not get your location. Drop a pin on the map instead.',
        'error',
      );
    }
  };

  return (
    <View style={styles.wrap}>
      <AppText variant="sectionLabel" color={colors.meta}>
        {label}
      </AppText>
      {value ? (
        <View style={styles.picked}>
          <Icon name="location" size={18} color={colors.ink} />
          <View style={styles.pickedText}>
            <AppText variant="bodyMedium" color={colors.ink} numberOfLines={2}>
              {value.address}
            </AppText>
            {value.pincode ? (
              <AppText variant="meta" color={colors.meta}>
                PIN {value.pincode}
              </AppText>
            ) : null}
          </View>
        </View>
      ) : hint ? (
        <AppText variant="meta" color={colors.meta}>
          {hint}
        </AppText>
      ) : null}
      <View style={styles.actions}>
        <PrimaryButton
          label="Use current location"
          tone="surface"
          loading={locating}
          disabled={disabled}
          onPress={useMyLocation}
          icon={<Icon name="locate" size={18} color={colors.ink} />}
        />
        <PrimaryButton
          label={value ? 'Move pin on map' : 'Pick on map'}
          tone="surface"
          disabled={disabled || locating}
          onPress={onPickOnMap}
          icon={<Icon name="map-outline" size={18} color={colors.ink} />}
        />
        {clearable && value ? (
          <PrimaryButton label="Remove location" tone="ghost" disabled={disabled} onPress={() => onChange(null)} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  picked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  pickedText: { flex: 1, gap: 2 },
  actions: { gap: spacing.sm },
});
