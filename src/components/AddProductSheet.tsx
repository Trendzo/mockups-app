import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useCaptureDraft } from '../store/captureDraft';
import { useProductDraft } from '../store/productDraft';
import { colors, radii, spacing } from '../theme/theme';
import { AppText } from './AppText';
import { BottomSheet, SheetSurface } from './BottomSheet';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

/** The three ways to start a product. One place, so Home, its FAB and guest mode agree. */
export function useAddProductActions() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const clearCapture = useCaptureDraft((s) => s.clear);
  return {
    fromPhotos: () => {
      clearCapture();
      navigation.navigate('SelectPhotos');
    },
    manual: () => {
      useProductDraft.getState().startCreate();
      navigation.navigate('ProductWizardBasics');
    },
    bulk: () => navigation.navigate('SelectPhotos', { bulk: true }),
    chat: () => navigation.navigate('ProductChat'),
  };
}

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Extra entries: Home offers the bulk queue; guests get the (beta) chat instead. */
  options?: { bulk?: boolean; chat?: boolean };
  /** Sub-line under the title. */
  hint?: string;
}

export function AddProductSheet({
  visible,
  onClose,
  options,
  hint = 'Products you publish go live on the Trendzo app for shoppers near you.',
}: Props) {
  const go = useAddProductActions();
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <SheetSurface style={styles.sheet}>
        <AppText variant="cardTitle" color={colors.ink} style={styles.title}>
          Add a product
        </AppText>
        <AppText variant="meta" color={colors.meta}>
          {hint}
        </AppText>
        <Option
          icon="camera-outline"
          title="Create with AI photos"
          hint="Photograph the garment — AI makes studio and on-model shots and drafts the description."
          onPress={pick(go.fromPhotos)}
        />
        <Option
          icon="create-outline"
          title="Enter details"
          hint="Add your own photos, price, sizes and stock."
          onPress={pick(go.manual)}
        />
        {options?.chat ? (
          <Option
            icon="chatbubbles-outline"
            title="Chat with AI (beta)"
            hint="Describe the product and send photos; the assistant fills in the listing."
            onPress={pick(go.chat)}
          />
        ) : null}
        {options?.bulk ? (
          <Option
            icon="albums-outline"
            title="Many products at once"
            hint="Queue photos for several garments and finish them later."
            onPress={pick(go.bulk)}
          />
        ) : null}
      </SheetSurface>
    </BottomSheet>
  );
}

function Option({
  icon,
  title,
  hint,
  onPress,
}: {
  icon: string;
  title: string;
  hint: string;
  onPress: () => void;
}) {
  return (
    <PressableScale onPress={onPress} toScale={0.98} style={styles.option}>
      <View style={styles.optionIcon}>
        <Icon name={icon} size={20} color={colors.accentInk} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyMedium" color={colors.ink}>
          {title}
        </AppText>
        <AppText variant="meta" color={colors.meta}>
          {hint}
        </AppText>
      </View>
      <Icon name="chevron-forward" size={18} color={colors.meta} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: { fontSize: 20, lineHeight: 24 },
  flex: { flex: 1 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.canvas,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
