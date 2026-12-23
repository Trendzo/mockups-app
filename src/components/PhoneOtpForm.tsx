import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Field } from './Field';
import { Icon } from './Icon';
import { OtpInput } from './OtpInput';
import { PressableScale } from './PressableScale';
import { PrimaryButton } from './PrimaryButton';
import { useToast } from './Toast';
import { fetchOtpConfig, loginRetailerOtp } from '../api/auth';
import { useOtp } from '../services/otp';
import { useRecentPhones } from '../store/recentPhones';
import type { AuthResult } from '../types/auth';
import { colors, spacing } from '../theme/theme';
import { Haptics } from '../utils/haptics';

const NATIONAL_RE = /^[0-9]{6,14}$/;
// India-only: dial code is fixed at +91 (no country selector).
const DIAL_CODE = '91';

/** Display a 10-digit number as "XXXXX XXXXX" (space after 5). Storage stays raw. */
export const formatPhone = (raw: string) => {
  const d = raw.replace(/\D/g, '').slice(0, 10);
  return d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
};

interface Props {
  /** Pre-fill the national number (e.g. a link from an "already registered" notice). */
  initialPhone?: string;
  /** The phone belongs to an account: signed in. */
  onSignedIn: (result: AuthResult) => void;
  /** The phone is verified but unregistered. `signupToken` is the proof the signup call needs. */
  onNewPhone: (info: { signupToken: string; phone: string }) => void;
  /** The OTP service is down (503): let the screen offer another way in. */
  onUnavailable?: () => void;
}

/**
 * Phone + OTP, the one front door for login AND signup: an existing number signs in, an unknown
 * one comes back with a signup token. The provider (MSG91 or Slide) follows the backend, see
 * services/otp.
 */
export function PhoneOtpForm({ initialPhone, onSignedIn, onNewPhone, onUnavailable }: Props) {
  const toast = useToast();
  const otpClient = useOtp(fetchOtpConfig);
  const OTP_LENGTH = otpClient.otpLength;
  const RESEND_SECONDS = otpClient.resendSeconds;

  const [phone, setPhone] = useState(
    (initialPhone ?? '').replace(/\D/g, '').replace(/^91/, '').slice(-10),
  );
  const recentPhones = useRecentPhones((s) => s.phones);
  const addRecentPhone = useRecentPhones((s) => s.add);
  const removeRecentPhone = useRecentPhones((s) => s.remove);
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [otp, setOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [phoneErr, setPhoneErr] = useState<string | undefined>();
  const [otpErr, setOtpErr] = useState<string | undefined>();
  const [resendIn, setResendIn] = useState(0);

  // Resend cooldown ticker.
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const sendOtp = async () => {
    setPhoneErr(undefined);
    const national = phone.trim();
    if (!NATIONAL_RE.test(national)) {
      setPhoneErr('Enter a valid phone number');
      return;
    }
    setSending(true);
    try {
      await otpClient.send(DIAL_CODE, national);
      setOtp('');
      setStep('otp');
      setResendIn(RESEND_SECONDS);
      addRecentPhone(national); // remember for quick refill next time
      Haptics.select();
    } catch (e: any) {
      console.error('[PhoneOtpForm] sendOtp failed:', {
        identifier: `${DIAL_CODE}${national}`,
        message: e?.message,
        code: e?.code,
        status: e?.status,
      });
      setPhoneErr(e?.message ?? 'Could not send OTP. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const resendOtp = async () => {
    if (resendIn > 0) return;
    try {
      await otpClient.resend();
      setResendIn(RESEND_SECONDS);
      toast.show('OTP resent', 'info');
    } catch (e: any) {
      toast.show(e?.message ?? 'Could not resend OTP', 'error');
    }
  };

  const verifyOtp = async (codeOverride?: string) => {
    setOtpErr(undefined);
    const code = (codeOverride ?? otp).replace(/\D/g, '');
    if (code.length !== OTP_LENGTH) {
      setOtpErr('Enter the code we sent');
      return;
    }
    if (verifying) return;
    setVerifying(true);
    try {
      const { accessToken, provider } = await otpClient.verify(code);
      const result = await loginRetailerOtp(accessToken, provider);
      Haptics.success();
      onSignedIn(result);
    } catch (e: any) {
      // The server only issues a signup token after it has verified the phone with the provider.
      // It is also what tells "no account yet" apart from a rejected OTP, which is a 401 too.
      if (e?.code === 'invalid_credentials' && typeof e?.signupToken === 'string') {
        onNewPhone({ signupToken: e.signupToken, phone: phone.trim() });
        return;
      }
      console.error('[PhoneOtpForm] verifyOtp failed:', {
        message: e?.message,
        code: e?.code,
        status: e?.status,
      });
      if (e?.status === 503) {
        toast.show('OTP login is temporarily unavailable - use email + password.', 'error');
        onUnavailable?.();
        return;
      }
      // No signup token on a 401 = signups are paused, or the code itself was rejected.
      // The shared 401 wording is about email + password, which is wrong here.
      setOtpErr(
        e?.code === 'invalid_credentials'
          ? 'We could not verify that code. Please request a new one.'
          : e?.message ?? 'Invalid or expired OTP.',
      );
    } finally {
      setVerifying(false);
    }
  };

  if (step === 'otp') {
    return (
      <View style={styles.form}>
        <AppText variant="body" color={colors.meta}>
          Enter the code sent to +{DIAL_CODE} {formatPhone(phone)}.
        </AppText>
        <View style={styles.otpField}>
          <AppText variant="sectionLabel" color={colors.meta}>
            Enter the {OTP_LENGTH}-digit code
          </AppText>
          <OtpInput
            value={otp}
            onChange={setOtp}
            length={OTP_LENGTH}
            autoFocus
            disabled={verifying}
            onComplete={(code) => void verifyOtp(code)}
          />
          {otpErr ? (
            <AppText variant="meta" color={colors.danger}>
              {otpErr}
            </AppText>
          ) : null}
        </View>
        <PrimaryButton label="Verify" tone="accent" loading={verifying} onPress={() => verifyOtp()} />
        <View style={styles.otpRow}>
          <PressableScale
            haptic={false}
            onPress={() => {
              setStep('phone');
              setOtp('');
              setOtpErr(undefined);
            }}
          >
            <AppText variant="bodyMedium" color={colors.ink}>
              Edit number
            </AppText>
          </PressableScale>
          <PressableScale haptic={false} disabled={resendIn > 0} onPress={resendOtp}>
            <AppText variant="bodyMedium" color={resendIn > 0 ? colors.meta : colors.ink}>
              {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
            </AppText>
          </PressableScale>
        </View>
      </View>
    );
  }

  const recent = recentPhones.filter((p) => p !== phone.trim());
  return (
    <View style={styles.form}>
      <Field
        label="Phone number"
        required
        prefix="+91"
        value={formatPhone(phone)}
        onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
        placeholder="98765 43210"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        maxLength={11}
        error={phoneErr}
      />

      {/* Tap a recently-used number to refill it. */}
      {recent.length ? (
        <View style={styles.recentWrap}>
          <AppText variant="meta" color={colors.meta}>
            Recent
          </AppText>
          <View style={styles.recentRow}>
            {recent.map((p) => (
              <View key={p} style={styles.recentChip}>
                <PressableScale
                  onPress={() => {
                    setPhone(p);
                    setPhoneErr(undefined);
                  }}
                  haptic={false}
                  style={styles.recentChipMain}
                >
                  <Icon name="time-outline" size={13} color={colors.meta} />
                  <AppText variant="meta" color={colors.ink}>
                    +91 {formatPhone(p)}
                  </AppText>
                </PressableScale>
                <PressableScale
                  onPress={() => removeRecentPhone(p)}
                  haptic={false}
                  hitSlop={8}
                  style={styles.recentChipX}
                >
                  <Icon name="close" size={12} color={colors.meta} />
                </PressableScale>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <PrimaryButton label="Send OTP" tone="accent" loading={sending} onPress={sendOtp} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  recentWrap: { gap: spacing.xs, marginTop: -spacing.sm },
  recentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingLeft: spacing.sm + 2,
    paddingRight: spacing.xs,
    height: 34,
    gap: spacing.xs,
  },
  recentChipMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  recentChipX: { padding: 4 },
  otpField: { gap: spacing.sm },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
