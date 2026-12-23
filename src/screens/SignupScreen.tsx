import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  AppText,
  BackButton,
  Banner,
  Field,
  HeroHeadline,
  LegalConsentRow,
  LocationField,
  PhoneOtpForm,
  PressableScale,
  PrimaryButton,
  Screen,
  useToast,
} from '../components';
import { ScreenProps } from '../navigation/types';
import { signupRetailer } from '../api/auth';
import { guestCredential, useAuth } from '../store/auth';
import { usePickedLocation } from '../store/locationPick';
import { colors, spacing } from '../theme/theme';
import { Haptics } from '../utils/haptics';
import type { PickedLocation } from '../utils/location';
import { formatPhone } from '../components/PhoneOtpForm';

/**
 * Create a store: phone OTP, then a store name (and, optionally, a pin). That is the whole
 * signup - the owner account and the store exist immediately and the app is usable straight
 * away. Business verification (KYC) comes later, from inside the app.
 *
 * Logging in with an unknown number lands here already verified (the `signupToken` route
 * param), skipping step 1. A guest on this device is upgraded in place, so its drafts stay.
 */
export function SignupScreen({ navigation, route }: ScreenProps<'Signup'>) {
  const toast = useToast();
  const setAuth = useAuth((s) => s.setAuth);

  const [verified, setVerified] = useState<{ signupToken: string; phone: string } | null>(
    route.params?.signupToken ? { signupToken: route.params.signupToken, phone: route.params.phone ?? '' } : null,
  );
  const [storeName, setStoreName] = useState('');
  const [nameErr, setNameErr] = useState<string | undefined>();
  const [location, setLocation] = useState<PickedLocation | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  usePickedLocation(setLocation);

  const submit = async () => {
    if (!verified || busy) return;
    const name = storeName.trim();
    if (name.length < 2) {
      setNameErr('Enter your store name');
      return;
    }
    if (!agreed) {
      setError('Please accept the Terms and Privacy Policy to continue.');
      return;
    }
    setNameErr(undefined);
    setError(null);
    setBusy(true);
    try {
      const result = await signupRetailer({
        signupToken: verified.signupToken,
        storeName: name,
        location: location ?? undefined,
        guest: guestCredential(),
      });
      Haptics.success();
      setAuth(result); // the app gate then opens the store
    } catch (e: any) {
      if (e?.code === 'signup_identifier_taken') {
        toast.show('This number already has an account. Log in instead.', 'info');
        navigation.navigate('Login', { method: 'phone', prefillPhone: verified.phone });
        return;
      }
      if (e?.status === 401) {
        // The 30-minute proof of the phone has run out.
        setVerified(null);
        toast.show('Please verify your phone number again.', 'info');
        return;
      }
      setError(e?.message ?? 'Could not create your store. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView
        style={styles.flex}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
      >
        <BackButton onPress={() => navigation.goBack()} />
        <View style={styles.header}>
          <AppText variant="sectionLabel" color={colors.meta}>
            Trendzo Studio
          </AppText>
          <HeroHeadline fontSize={44} style={styles.headline} lines={[{ text: 'Create your' }, { text: 'store' }]} />
          <AppText variant="body" color={colors.meta}>
            {verified
              ? 'Just a name to start. You can verify your business details later.'
              : 'Verify your phone number to get started.'}
          </AppText>
        </View>

        {verified ? (
          <View style={styles.form}>
            {verified.phone ? (
              <Banner tone="success" title="Phone verified" message={`+91 ${formatPhone(verified.phone)}`} />
            ) : null}
            <Field
              label="Store name"
              required
              value={storeName}
              onChangeText={(t) => {
                setStoreName(t);
                setNameErr(undefined);
              }}
              placeholder="e.g. Sharma Fashions"
              autoCapitalize="words"
              maxLength={120}
              error={nameErr}
            />
            <LocationField
              label="Store location (optional)"
              hint="Pin your shop so shoppers nearby can find it. You can do this later."
              value={location}
              onChange={setLocation}
              onPickOnMap={() => navigation.navigate('LocationPicker')}
              clearable
              disabled={busy}
            />
            <LegalConsentRow
              agreed={agreed}
              onToggle={() => setAgreed((a) => !a)}
              onView={(kind) => navigation.navigate('LegalDoc', { kind })}
            />
            {error ? <Banner tone="danger" title="Couldn't create your store" message={error} /> : null}
            <PrimaryButton label="Create store" tone="accent" loading={busy} onPress={submit} />
          </View>
        ) : (
          <PhoneOtpForm
            initialPhone={route.params?.phone}
            onSignedIn={(result) => {
              // The number already has an account: this was a login after all.
              toast.show('Welcome back - you already have an account.', 'info');
              setAuth(result);
            }}
            onNewPhone={setVerified}
          />
        )}

        <PressableScale
          haptic={false}
          style={styles.linkRow}
          onPress={() => navigation.navigate('Login')}
        >
          <AppText variant="body" color={colors.meta}>
            Already have an account?{' '}
          </AppText>
          <AppText variant="bodyMedium" color={colors.ink}>
            Log in
          </AppText>
        </PressableScale>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.xl },
  header: { gap: spacing.sm },
  headline: { marginVertical: spacing.xs },
  form: { gap: spacing.lg },
  linkRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
});
