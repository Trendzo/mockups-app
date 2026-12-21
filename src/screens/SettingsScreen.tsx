import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ListRow, Screen, ScreenHeader, SectionHeader, StatusChip } from '../components';
import { ScreenProps } from '../navigation/types';
import { useStoreGate } from '../navigation/useStoreGate';
import { useRetailerMe } from '../api/onboardingHooks';
import { useInbox } from '../api/notifications';
import { usePermissions } from '../utils/usePermission';
import { spacing } from '../theme/theme';

/** App preferences and assistants. Account/store management stays on Profile. */
export function SettingsScreen({ navigation }: ScreenProps<'Settings'>) {
  const { can } = usePermissions();
  const gate = useStoreGate();
  const store = useRetailerMe().data?.store ?? null;
  const inbox = useInbox();
  // Counter-billing tools only exist once billing is switched on and the store can still sell.
  const showBilling =
    store?.posBillingEnabled === true && !(gate.mode === 'restricted' && !gate.abilities.counterBilling);
  const canSalesHistory = can('pos.view');
  const canLabels = can('pos.labels');
  // Chat creates and edits product drafts, so it follows the same rule as the product wizard.
  const canUseChatbot = can('listings.create') && can('listings.edit') && gate.abilities.editCatalog;

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader overline="Account" title="Settings" onBack={() => navigation.goBack()} />

        {showBilling && (canSalesHistory || canLabels) ? (
          <View style={styles.group}>
            <SectionHeader label="Billing counter" />
            {canSalesHistory ? (
              <ListRow
                icon="receipt-outline"
                label="Sales history"
                hint="Every counter bill, receipts and returns"
                onPress={() => navigation.navigate('PosSales')}
              />
            ) : null}
            {canSalesHistory ? (
              <ListRow
                icon="calculator-outline"
                label="Day summary & cash"
                hint="Today's sales, cash drawer and day close"
                onPress={() => navigation.navigate('RegisterDay')}
              />
            ) : null}
            {canLabels ? (
              <ListRow
                icon="pricetag-outline"
                label="Product labels"
                hint="Print price and barcode labels"
                onPress={() => navigation.navigate('PosLabels')}
              />
            ) : null}
          </View>
        ) : null}

        <View style={styles.group}>
          <SectionHeader label="Preferences" />
          <ListRow
            icon="notifications-outline"
            label="Notifications"
            hint="Your inbox of order and account alerts"
            badge={inbox.unread}
            onPress={() => navigation.navigate('Notifications')}
          />
          <ListRow
            icon="notifications-outline"
            label="Notification settings"
            hint="Channels, language and dashboard tiles"
            onPress={() => navigation.navigate('NotificationSettings')}
          />
        </View>

        <View style={styles.group}>
          <SectionHeader label="Assistants" />
          <ListRow
            icon="chatbubbles-outline"
            label="Chatbot"
            hint={
              canUseChatbot
                ? 'Add a product by chatting'
                : 'Needs permission to create and edit products'
            }
            right={<StatusChip label="BETA" tone="neutral" />}
            onPress={canUseChatbot ? () => navigation.navigate('ProductChat') : undefined}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.screenH, paddingBottom: spacing.xl, gap: spacing.lg },
  group: { gap: spacing.sm },
});
