import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import {
  AppText,
  BackButton,
  Banner,
  DocumentUpload,
  Field,
  LocationField,
  PrimaryButton,
  Screen,
  StatusChip,
  useToast,
} from '../components';
import { ScreenProps } from '../navigation/types';
import { useRetailerMe } from '../api/onboardingHooks';
import { errorMessage } from '../api/request';
import {
  useSaveVerificationDetails,
  useSaveVerificationDocument,
  useSubmitVerification,
  useVerification,
} from '../api/verification';
import { usePickedLocation } from '../store/locationPick';
import type { VerificationDocument, VerificationField, VerificationFieldKey } from '../types/verification';
import { PickedLocation } from '../utils/location';
import {
  AddressDraft,
  buildDetailsPatch,
  canSubmitCycle,
  DetailsPatchResult,
  draftFromCycle,
  flaggedItems,
  formatFieldValue,
  isWorkingPhase,
  missingItems,
  phaseCopy,
  VerificationDraft,
  verificationPhase,
} from '../utils/verification';
import { Haptics } from '../utils/haptics';
import { formatDate } from '../utils/format';
import { colors, radii, spacing } from '../theme/theme';

const asLocation = (a: AddressDraft): PickedLocation | null =>
  a.lat != null && a.lng != null
    ? { lat: a.lat, lng: a.lng, address: a.line, pincode: a.pincode || undefined, stateCode: a.stateCode || undefined }
    : null;

/**
 * Store verification (KYC): the "verify later" step after instant signup. One screen for every
 * state - fill in (draft), declined (a fresh draft with the reason), with the reviewer
 * (read-only), sent back (only the flagged items editable), periodic renewal (documents only)
 * and approved. What is editable is decided by the server per item; the phase only picks the
 * banner and which actions are offered (see utils/verification).
 */
export function VerificationScreen({ navigation }: ScreenProps<'Verification'>) {
  const toast = useToast();
  const verification = useVerification();
  const me = useRetailerMe();
  const saveDetails = useSaveVerificationDetails();
  const saveDocument = useSaveVerificationDocument();
  const submit = useSubmitVerification();

  const state = verification.data;
  const cycle = state?.cycle ?? null;
  const phase = state ? verificationPhase(state) : null;
  const working = phase != null && isWorkingPhase(phase);
  const store = me.data?.store ?? null;

  const [draft, setDraft] = useState<VerificationDraft | null>(null);
  const [errors, setErrors] = useState<DetailsPatchResult['errors']>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Seed the form from the server, and again only when the server's values actually change
  // (the 30s poll returns a new object each time, which must not wipe what is being typed).
  const signature = cycle
    ? `${cycle.id}|${cycle.status}|${JSON.stringify(cycle.fields.map((f) => [f.key, f.value, f.editable]))}`
    : '';
  useEffect(() => {
    if (!cycle) return;
    setDraft(draftFromCycle(cycle, store));
    setErrors({});
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const edit = (patch: Partial<VerificationDraft>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    setDirty(true);
  };
  const editAddress = (patch: Partial<AddressDraft>) => draft && edit({ address: { ...draft.address, ...patch } });

  usePickedLocation((loc) => setAddressFromPin(loc));
  const setAddressFromPin = (loc: PickedLocation | null) => {
    if (!loc || !draft) return;
    editAddress({
      line: loc.address,
      pincode: loc.pincode ?? draft.address.pincode,
      stateCode: loc.stateCode ?? draft.address.stateCode,
      lat: loc.lat,
      lng: loc.lng,
    });
  };

  /** Save the changed fields. Returns false when something in the form needs fixing first. */
  const save = async (): Promise<boolean> => {
    if (!cycle || !draft) return true;
    const { patch, errors: found } = buildDetailsPatch(cycle, draft);
    setErrors(found);
    if (Object.keys(patch).length) {
      await saveDetails.mutateAsync(patch);
    }
    setDirty(Object.keys(found).length > 0);
    return Object.keys(found).length === 0;
  };

  const onSaveDraft = async () => {
    setSaving(true);
    try {
      if (await save()) toast.show('Saved', 'success');
      else toast.show('Fix the highlighted fields to save them', 'error');
    } catch (e) {
      toast.show(errorMessage(e, 'Could not save'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = async () => {
    setSaving(true);
    try {
      if (!(await save())) {
        toast.show('Fix the highlighted fields first', 'error');
        return;
      }
      await submit.mutateAsync(undefined);
      Haptics.success();
      toast.show('Submitted for review', 'success');
    } catch (e) {
      toast.show(errorMessage(e, 'Could not submit'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const onUpload = async (doc: VerificationDocument, url: string) => {
    try {
      await saveDocument.mutateAsync({ kind: doc.kind, url });
    } catch (e) {
      toast.show(errorMessage(e, 'Upload failed'), 'error');
    }
  };

  const copy = state && phase ? phaseCopy(phase, state) : null;
  const flagged = cycle && phase === 'fix' ? flaggedItems(cycle) : [];
  const missing = cycle && draft ? missingItems(cycle, draft) : [];
  const ready = !!cycle && !!draft && canSubmitCycle(cycle, draft);
  const uploadingDoc = saveDocument.isPending ? saveDocument.variables?.kind : null;
  const busy = saving || submit.isPending;

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
      >
        <BackButton onPress={() => navigation.goBack()} />
        <View style={styles.header}>
          <AppText variant="sectionLabel" color={colors.meta}>
            Store
          </AppText>
          <AppText variant="cardTitle" color={colors.ink} style={styles.h1}>
            Verification
          </AppText>
        </View>

        {verification.isLoading ? (
          <ActivityIndicator color={colors.ink} />
        ) : verification.isError && !state ? (
          <Banner
            tone="danger"
            title="Couldn't load verification"
            message={errorMessage(verification.error, 'Check your connection and try again.')}
            actionLabel="Retry"
            onAction={() => verification.refetch()}
          />
        ) : (
          <>
            {copy ? <Banner tone={copy.tone} title={copy.title} message={copy.message} /> : null}

            {state?.verified && state.verifiedAt ? (
              <AppText variant="meta" color={colors.meta}>
                Verified on {formatDate(state.verifiedAt)}
              </AppText>
            ) : null}

            {flagged.length ? (
              <View style={styles.flagged}>
                <AppText variant="bodyMedium" color={colors.ink}>
                  Needs your attention
                </AppText>
                {flagged.map((label) => (
                  <AppText key={label} variant="meta" color={colors.danger}>
                    • {label}
                  </AppText>
                ))}
              </View>
            ) : null}

            {cycle && draft && cycle.fields.length ? (
              <View style={styles.section}>
                <AppText variant="sectionLabel" color={colors.meta}>
                  Business details
                </AppText>
                {cycle.fields.map((f) => (
                  <FieldBlock
                    key={f.key}
                    field={f}
                    draft={draft}
                    error={errors[f.key]}
                    disabled={busy}
                    onChange={edit}
                    onAddressChange={editAddress}
                    onPin={setAddressFromPin}
                    onPickOnMap={() => navigation.navigate('LocationPicker')}
                  />
                ))}
              </View>
            ) : null}

            {cycle ? (
              <View style={styles.section}>
                <AppText variant="sectionLabel" color={colors.meta}>
                  Documents
                </AppText>
                {cycle.documents.map((doc) => (
                  <DocumentUpload
                    key={doc.kind}
                    label={doc.label}
                    required={doc.required && doc.status !== 'verified'}
                    status={uploadingDoc === doc.kind ? 'pending_review' : doc.status}
                    value={doc.fileUrl}
                    // Exactly what is wrong with THIS file, so only it needs replacing.
                    error={doc.status === 'rejected' ? doc.reviewerNote || 'Rejected - please upload a clear, current copy' : null}
                    disabled={!working || !doc.editable || busy}
                    onUploaded={(url) => onUpload(doc, url)}
                  />
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {cycle && working ? (
        <View style={styles.footer}>
          {dirty ? <PrimaryButton label="Save progress" tone="surface" loading={saving && !submit.isPending} disabled={busy} onPress={onSaveDraft} /> : null}
          <PrimaryButton label="Submit for review" tone="accent" loading={submit.isPending} disabled={busy || !ready} onPress={onSubmit} />
          {!ready && missing.length ? (
            <AppText variant="meta" color={colors.meta} style={styles.hint}>
              Still needed: {missing.join(', ')}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

/** One business-detail field: an input when the server lets it be edited, else its saved value + review. */
function FieldBlock({
  field,
  draft,
  error,
  disabled,
  onChange,
  onAddressChange,
  onPin,
  onPickOnMap,
}: {
  field: VerificationField;
  draft: VerificationDraft;
  error?: string;
  disabled: boolean;
  onChange: (patch: Partial<VerificationDraft>) => void;
  onAddressChange: (patch: Partial<AddressDraft>) => void;
  onPin: (loc: PickedLocation | null) => void;
  onPickOnMap: () => void;
}) {
  const flagged = field.review?.status === 'needs_change';
  const note = flagged ? field.review?.note || 'Please check this and correct it.' : undefined;

  if (!field.editable) {
    return (
      <View style={styles.readRow}>
        <View style={styles.readHead}>
          <AppText variant="meta" color={colors.meta} style={styles.flex}>
            {field.label}
          </AppText>
          {field.review?.status === 'ok' ? <StatusChip label="approved" tone="success" /> : null}
        </View>
        <AppText variant="bodyMedium" color={colors.ink}>
          {formatFieldValue(field.value)}
        </AppText>
      </View>
    );
  }

  const shown = error ?? note;
  const tone = { required: field.required, error: shown, editable: !disabled };

  switch (field.key as VerificationFieldKey) {
    case 'address':
      return (
        <View style={styles.group}>
          <LocationField
            label={`${field.label}${field.required ? ' *' : ''}`}
            hint="Drop a pin on your shop. We read the address, pincode and state from it."
            value={asLocation(draft.address)}
            onChange={onPin}
            onPickOnMap={onPickOnMap}
            disabled={disabled}
          />
          <Field
            label="Address"
            value={draft.address.line}
            onChangeText={(line) => onAddressChange({ line })}
            placeholder="Shop no., street, area"
            editable={tone.editable}
            error={shown}
            boxed
          />
          <Field
            label="Pincode"
            value={draft.address.pincode}
            onChangeText={(t) => onAddressChange({ pincode: t.replace(/\D/g, '').slice(0, 6) })}
            placeholder="6 digits"
            keyboardType="number-pad"
            maxLength={6}
            editable={tone.editable}
            boxed
          />
        </View>
      );
    case 'bank':
      return (
        <View style={styles.group}>
          <AppText variant="sectionLabel" color={colors.meta}>
            {field.label}
            {field.required ? ' *' : ''}
          </AppText>
          <Field
            label="Account holder"
            value={draft.bank.accountHolder}
            onChangeText={(accountHolder) => onChange({ bank: { ...draft.bank, accountHolder } })}
            placeholder="Name on the account"
            editable={tone.editable}
            boxed
          />
          <Field
            label="Account number"
            value={draft.bank.accountNumber}
            onChangeText={(t) => onChange({ bank: { ...draft.bank, accountNumber: t.replace(/\D/g, '').slice(0, 20) } })}
            keyboardType="number-pad"
            editable={tone.editable}
            boxed
          />
          <Field
            label="IFSC"
            value={draft.bank.ifsc}
            onChangeText={(t) => onChange({ bank: { ...draft.bank, ifsc: t.toUpperCase().replace(/\s/g, '').slice(0, 11) } })}
            placeholder="HDFC0001234"
            autoCapitalize="characters"
            autoCorrect={false}
            editable={tone.editable}
            error={shown}
            boxed
          />
        </View>
      );
    case 'gstin':
    case 'pan': {
      const key = field.key as 'gstin' | 'pan';
      return (
        <Field
          label={field.label}
          required={field.required}
          value={draft[key]}
          onChangeText={(t) => onChange({ [key]: t.toUpperCase().replace(/\s/g, '').slice(0, key === 'gstin' ? 15 : 10) })}
          placeholder={key === 'gstin' ? '27ABCDE1234F1Z5' : 'ABCDE1234F'}
          autoCapitalize="characters"
          autoCorrect={false}
          editable={tone.editable}
          error={shown}
          boxed
        />
      );
    }
    case 'email':
      return (
        <Field
          label={field.label}
          required={field.required}
          value={draft.email}
          onChangeText={(email) => onChange({ email })}
          placeholder="you@store.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={tone.editable}
          error={shown}
          boxed
        />
      );
    default: {
      const key = field.key as 'registered_name' | 'owner_name';
      return (
        <Field
          label={field.label}
          required={field.required}
          value={draft[key]}
          onChangeText={(t) => onChange({ [key]: t })}
          autoCapitalize="words"
          editable={tone.editable}
          error={shown}
          boxed
        />
      );
    }
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  header: { gap: spacing.xs },
  h1: { fontSize: 24, lineHeight: 28 },
  section: { gap: spacing.md, marginTop: spacing.sm },
  group: { gap: spacing.sm },
  flagged: {
    backgroundColor: 'rgba(229,72,77,0.08)',
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.xs,
  },
  readRow: { backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.md, gap: 2 },
  readHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  footer: { paddingVertical: spacing.md, gap: spacing.sm },
  hint: { textAlign: 'center' },
});
