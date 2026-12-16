import React, { useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ImageStyle } from 'react-native';
import { AppText } from '../../components';
import { colors, radii } from '../../theme/theme';

/**
 * Photos this device just uploaded, keyed by their uploaded URL. Showing the local file means a
 * thumbnail appears the moment a photo is picked, and still appears if the uploaded copy is slow
 * or unreachable (a dark box is what a failed network image looks like).
 */
const previews = new Map<string, string>();
export const rememberPreview = (remoteUrl: string, localUri: string) => { previews.set(remoteUrl, localUri); };

/** A product photo that never renders as a blank box: local preview first, then the network copy, then a labelled placeholder. */
export function Photo({ url, style, label = 'Photo' }: {
  url: string | null | undefined;
  style?: StyleProp<ImageStyle>;
  label?: string;
}) {
  const local = url ? previews.get(url) : undefined;
  const [failedLocal, setFailedLocal] = useState(false);
  const [failedRemote, setFailedRemote] = useState(false);
  const uri = local && !failedLocal ? local : url && !failedRemote ? url : null;
  if (!uri) {
    return (
      <View style={[styles.placeholder, style as object]} accessibilityLabel={`${label} could not be loaded`}>
        <AppText variant="meta" color={colors.meta}>No preview</AppText>
      </View>
    );
  }
  return (
    <Image source={{ uri }} style={[styles.image, style]} resizeMode="cover" accessibilityLabel={label}
      onError={() => { if (uri === local) setFailedLocal(true); else setFailedRemote(true); }} />
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: colors.hairline },
  placeholder: { backgroundColor: colors.hairline, alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm },
});
