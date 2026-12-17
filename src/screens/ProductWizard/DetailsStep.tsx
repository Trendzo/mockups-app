import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { KeyboardStickyView, PrimaryButton, Screen } from '../../components';
import { ScreenProps } from '../../navigation/types';
import { colors, spacing } from '../../theme/theme';
import { DetailsFields } from './ProductFields';
import { WizardHeader } from './WizardHeader';
import { useExitWizardToHome } from './useExitToHome';

export function DetailsStep({ navigation }: ScreenProps<'ProductWizardDetails'>) {
  const exitHome = useExitWizardToHome();

  return (
    <Screen edges={['top']}>
      <ScrollView
        style={styles.flex}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <WizardHeader step={3} onBack={exitHome} />
        <DetailsFields />
      </ScrollView>

      <KeyboardStickyView style={styles.footer} minBottom={spacing.md}>
        <PrimaryButton
          label="Next · Review"
          tone="accent"
          onPress={() => navigation.navigate('ProductWizardReview')}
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
