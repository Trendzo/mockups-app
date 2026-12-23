import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import {
  AppText,
  Banner,
  Field,
  HeroHeadline,
  PhoneOtpForm,
  PressableScale,
  PrimaryButton,
  Screen,
  useToast,
} from '../components';
import { ScreenProps } from '../navigation/types';
import { loginRetailer } from '../api/auth';
import { useAuth } from '../store/auth';
import { GuestEntryLink } from '../components/GuestEntryLink';
import { colors, spacing } from '../theme/theme';
import { Haptics } from '../utils/haptics';
import { PRIVACY_URL, SUPPORT_URL, TERMS_URL } from '../config/legal';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginScreen({ navigation, route }: ScreenProps<'Login'>) {
  const toast = useToast();
  const setAuth = useAuth((s) => s.setAuth);
  const logoutReason = useAuth((s) => s.logoutReason);
  const clearLogoutReason = useAuth((s) => s.clearLogoutReason);

  const params = route.params;
  // OTP is the primary method; email/password is the secondary fallback. A signup
  // that collided with an existing account routes here with the method to use.
  const [method, setMethod] = useState<'phone' | 'email'>(params?.method ?? 'phone');

  // Email state - prefilled from a colliding signup so the user just types the password.
  const [email, setEmail] = useState(params?.prefillEmail ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const onEmailSubmit = async () => {
    const e: typeof errors = {};
    if (!EMAIL_RE.test(email.trim())) e.email = 'Enter a valid email';
    if (password.length < 4) e.password = 'At least 4 characters';
    setErrors(e);
    if (Object.keys(e).length) return;

    setBusy(true);
    try {
      const result = await loginRetailer({ email, password });
      Haptics.success();
      setAuth(result);
    } catch (err: any) {
      if (err?.code === 'invalid_credentials') {
        setErrors({ password: 'Incorrect email or password' });
      }
      toast.show(err?.message ?? 'Login failed', 'error');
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
        <View style={styles.header}>
          <AppText variant="sectionLabel" color={colors.meta}>
            Trendzo Studio
          </AppText>
          <HeroHeadline fontSize={48} style={styles.headline} lines={[{ text: 'Log in' }]} />
          <AppText variant="body" color={colors.meta}>
            {method === 'email' ? 'Sign in with your email and password.' : 'Log in with your phone number.'}
          </AppText>
        </View>

        {logoutReason === 'expired' ? (
          <Banner
            tone="warning"
            title="Session expired"
            message="You were signed out for your security. Please sign in again."
            actionLabel="Dismiss"
            onAction={clearLogoutReason}
          />
        ) : null}

        {logoutReason === 'guest_claimed' ? (
          <Banner
            tone="success"
            title="Your products moved to your account"
            message="Your drafts are waiting in your catalogue. Log in to continue."
            actionLabel="Dismiss"
            onAction={clearLogoutReason}
          />
        ) : null}

        {method === 'phone' ? (
          <PhoneOtpForm
            initialPhone={params?.prefillPhone}
            onSignedIn={setAuth} // the app gate then routes on /retailer/me
            onNewPhone={({ signupToken, phone }) => {
              toast.show("No account for this number yet - let's set up your store.", 'info');
              navigation.navigate('Signup', { signupToken, phone });
            }}
            onUnavailable={() => setMethod('email')}
          />
        ) : (
          <View style={styles.form}>
            <Field
              label="Email"
              required
              value={email}
              onChangeText={setEmail}
              placeholder="you@store.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.email}
            />
            <Field
              label="Password"
              required
              value={password}
              onChangeText={setPassword}
              placeholder="Your password"
              secureTextEntry
              autoCapitalize="none"
              error={errors.password}
            />
            <PrimaryButton label="Log in" tone="accent" loading={busy} onPress={onEmailSubmit} />
          </View>
        )}

        {/* Switch primary/secondary method */}
        <PressableScale
          haptic={false}
          style={styles.linkRow}
          onPress={() => setMethod(method === 'phone' ? 'email' : 'phone')}
        >
          <AppText variant="body" color={colors.meta}>
            {method === 'phone' ? 'Prefer email? ' : 'Prefer phone? '}
          </AppText>
          <AppText variant="bodyMedium" color={colors.ink}>
            {method === 'phone' ? 'Log in with email' : 'Log in with phone'}
          </AppText>
        </PressableScale>

        <PressableScale onPress={() => navigation.navigate('Signup')} haptic={false} style={styles.linkRow}>
          <AppText variant="body" color={colors.meta}>
            New here?{' '}
          </AppText>
          <AppText variant="bodyMedium" color={colors.ink}>
            Create your store
          </AppText>
        </PressableScale>

        <GuestEntryLink />

        <View style={styles.legalRow}>
          <PressableScale haptic={false} onPress={() => Linking.openURL(PRIVACY_URL)}>
            <AppText variant="meta" color={colors.meta}>
              Privacy
            </AppText>
          </PressableScale>
          <PressableScale haptic={false} onPress={() => Linking.openURL(TERMS_URL)}>
            <AppText variant="meta" color={colors.meta}>
              Terms
            </AppText>
          </PressableScale>
          <PressableScale haptic={false} onPress={() => Linking.openURL(SUPPORT_URL)}>
            <AppText variant="meta" color={colors.meta}>
              Support
            </AppText>
          </PressableScale>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingTop: spacing.xxl, gap: spacing.xl },
  header: { gap: spacing.sm },
  headline: { marginVertical: spacing.xs },
  form: { gap: spacing.lg },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  legalRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingBottom: spacing.lg,
  },
});
