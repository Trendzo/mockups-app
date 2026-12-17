import React, { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { KeyboardStickyView, PrimaryButton, Screen } from '../../components';
import { ScreenProps } from '../../navigation/types';
import { spacing, colors } from '../../theme/theme';
import { BasicInfoFields, GalleryField } from './ProductFields';
import { WizardHeader } from './WizardHeader';
import { useExitWizardToHome } from './useExitToHome';

export function BasicsStep({ navigation }: ScreenProps<'ProductWizardBasics'>) {
  const exitHome = useExitWizardToHome();
  const [dragging, setDragging] = useState(false);

  return (
    <Screen edges={['top']}>
      <ScrollView
        style={styles.flex}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!dragging}
        contentContainerStyle={styles.content}
      >
        <WizardHeader step={1} onBack={exitHome} />
        <BasicInfoFields />
        <GalleryField onDragging={setDragging} />
      </ScrollView>

      <KeyboardStickyView style={styles.footer} minBottom={spacing.md}>
        <PrimaryButton
          label="Next · Variants"
          tone="accent"
          onPress={() => navigation.navigate('ProductWizardVariants')}
        />
      </KeyboardStickyView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: spacing.md, paddingBottom: spacing.lg, gap: spacing.lg },
  footer: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.canvas,
  },
});
