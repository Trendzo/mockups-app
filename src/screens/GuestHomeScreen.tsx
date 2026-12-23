import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, PrimaryButton } from '../components';
import { DraftWorkspace, workspaceCardStyle } from '../components/DraftWorkspace';
import { ScreenProps } from '../navigation/types';
import { colors, spacing } from '../theme/theme';

/**
 * Home for a GUEST: build a few draft products (the cap is admin-controlled), then create your
 * store to add more and publish. Registered as the `Main` route of the guest stack so the
 * wizard's existing "back to Main" resets land here.
 */
export function GuestHomeScreen({ navigation }: ScreenProps<'Main'>) {
  return (
    <DraftWorkspace
      navigation={navigation}
      title="Your products"
      allowanceHint={(atCap) =>
        atCap
          ? 'You have used your free products. Create your store to add more.'
          : 'Drafts are saved. Create your store to add more and publish.'
      }
      emptyMessage="Photograph a garment, enter the details yourself, or chat with the assistant. Nothing goes live until you have a store."
      addHint="Saved as drafts. Create your store whenever you are ready."
      footer={
        <View style={styles.card}>
          <AppText variant="bodyMedium" color={colors.ink}>
            Ready to sell?
          </AppText>
          <AppText variant="meta" color={colors.meta}>
            Create your store with just your phone number. Everything you have made here stays with you.
          </AppText>
          <PrimaryButton label="Create your store" tone="ink" onPress={() => navigation.navigate('Signup')} />
          <PrimaryButton label="I already have an account" tone="ghost" onPress={() => navigation.navigate('Login')} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  card: { ...workspaceCardStyle, gap: spacing.sm },
});
