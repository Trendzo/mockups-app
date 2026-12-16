import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Icon, PrimaryButton } from '../../components';
import { colors, radii, spacing } from '../../theme/theme';

/** First screen of a new product: one clear thing to do, and what happens next. */
export function EmptyState({ disabled, onCamera, onGallery }: {
  disabled: boolean; onCamera: () => void; onGallery: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.badge}><Icon name="camera-outline" size={30} color={colors.ink} /></View>
      <AppText variant="cardTitle" color={colors.ink} style={styles.center}>Start with photos</AppText>
      <AppText variant="body" color={colors.meta} style={styles.center}>
        Add every photo of one product: different angles, or the same item in other colours. I will fill in the
        name, category and colours for you.
      </AppText>
      <View style={styles.buttons}>
        <PrimaryButton label="Take a photo" onPress={onCamera} disabled={disabled} />
        <PrimaryButton label="Choose from gallery" tone="surface" onPress={onGallery} disabled={disabled} style={styles.outlined} />
      </View>
      <View style={styles.steps}>
        {['Photos in', 'Check what I found', 'Sizes, price, stock', 'Publish'].map((step, index) => (
          <View key={step} style={styles.step}>
            <View style={styles.stepDot}><AppText variant="meta" color={colors.accentInk}>{index + 1}</AppText></View>
            <AppText variant="meta" color={colors.meta} numberOfLines={2}>{step}</AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, borderRadius: radii.sheet, backgroundColor: colors.surface, gap: spacing.md, alignItems: 'stretch' },
  badge: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  buttons: { gap: spacing.sm },
  outlined: { borderWidth: 1.5, borderColor: colors.hairline },
  steps: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs, paddingTop: spacing.xs },
  step: { flex: 1, alignItems: 'center', gap: spacing.xs },
  stepDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
});
