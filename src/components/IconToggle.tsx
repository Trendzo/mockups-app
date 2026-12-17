import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { colors } from '../theme/theme';

interface IconToggleProps {
  on: boolean;
  onPress: () => void;
  /** Icon on the knob while on / off. */
  iconOn: string;
  iconOff: string;
  /** Knob icon colour while off (on is always the success green). */
  offIconColor?: string;
  /** Spoken label — the toggle itself shows no text. */
  accessibilityLabel: string;
  /** Request in flight: dims the pill (taps are ignored by the caller). */
  pending?: boolean;
}

/**
 * Compact label-less on/off pill for screen headers. Fixed size, so flipping it
 * never shifts the header. On = green track, knob right; off = grey track, knob left.
 */
export function IconToggle({
  on,
  onPress,
  iconOn,
  iconOff,
  offIconColor = colors.meta,
  accessibilityLabel,
  pending,
}: IconToggleProps) {
  return (
    <PressableScale
      onPress={onPress}
      toScale={0.94}
      haptic={false}
      accessibilityRole="switch"
      accessibilityState={{ checked: on, busy: !!pending }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={[
        styles.track,
        { backgroundColor: on ? colors.success : colors.cardGray },
        pending ? styles.pending : null,
      ]}
    >
      <View style={[styles.knob, on ? styles.knobOn : null]}>
        <Icon
          name={on ? iconOn : iconOff}
          size={14}
          color={on ? colors.success : offIconColor}
        />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 52,
    height: 30,
    borderRadius: 15,
    padding: 3,
    justifyContent: 'center',
  },
  pending: { opacity: 0.6 },
  knob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  knobOn: { alignSelf: 'flex-end' },
});
