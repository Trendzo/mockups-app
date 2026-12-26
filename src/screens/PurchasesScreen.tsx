/**
 * Three quick captures at the counter or the loading door: a supplier's bill (saved as a draft, with stock
 * counted in by scanning), a petty expense, and a payment to a supplier.
 */
import React, { useState } from 'react';
import { PermissionsAndroid, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Asset, launchCamera, launchImageLibrary } from 'react-native-image-picker';
import {
  AppText,
  CodeScannerModal,
  Field,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  useToast,
} from '../components';
import { lookupProducts } from '../api/pos';
import {
  createDraftBill,
  createSupplier,
  DraftLine,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  istToday,
  listSuppliers,
  PayMethod,
  PickedPhoto,
  recordExpense,
  recordPayment,
  uploadAttachment,
} from '../api/purchases';
import { errorMessage, idempotencyKey } from '../api/request';
import { ScreenProps } from '../navigation/types';
import { colors, spacing } from '../theme/theme';
import { Icon } from '../components/Icon';
import { usePermissions } from '../utils/usePermission';

type Mode = 'bill' | 'expense' | 'payment';

const toPaise = (rupees: string): number | null =>
  /^\d{1,10}(\.\d{1,2})?$/.test(rupees.trim()) ? Math.round(Number(rupees) * 100) : null;

/** Uploads once, when saving, so a retaken photo leaves nothing behind. */
function usePhoto() {
  const toast = useToast();
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const take = async (from: 'camera' | 'library') => {
    if (from === 'camera' && Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        toast.show('Allow the camera in Settings to take a photo', 'error');
        return;
      }
    }
    const open = from === 'camera' ? launchCamera : launchImageLibrary;
    const res = await open({ mediaType: 'photo', quality: 0.8, maxWidth: 2400, maxHeight: 2400 });
    if (res.errorCode) {
      toast.show(res.errorMessage ?? 'Could not get the photo', 'error');
      return;
    }
    const asset: Asset | undefined = res.assets?.[0];
    if (asset?.uri) {
      setPhoto({ uri: asset.uri, name: asset.fileName ?? 'bill.jpg', type: asset.type ?? 'image/jpeg' });
    }
  };
  const picker = (
    <View style={styles.row}>
      <PrimaryButton label={photo ? 'Retake photo' : 'Take photo'} icon={<Icon name="camera-outline" size={18} color={colors.ink} />} tone="surface" fullWidth={false} onPress={() => void take('camera')} />
      <PrimaryButton label="From gallery" tone="surface" fullWidth={false} onPress={() => void take('library')} />
      {photo ? <AppText variant="meta">Photo added</AppText> : null}
    </View>
  );
  return { photo, picker, upload: () => (photo ? uploadAttachment(photo) : Promise.resolve(null)) };
}

/** Run a save once: the same request key until it succeeds, so a retry cannot record twice. */
function useSave(prefix: string, done: () => void) {
  const toast = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(() => idempotencyKey(prefix));
  const save = async (write: (clientKey: string) => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await write(key);
      toast.show(message, 'success');
      setKey(idempotencyKey(prefix));
      void qc.invalidateQueries({ queryKey: ['pos'] });
      done();
    } catch (e) {
      toast.show(errorMessage(e, 'Could not save'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return { busy, save };
}

function useSupplierSelect() {
  const [selected, setSelected] = useState<string[]>([]);
  const q = useQuery({ queryKey: ['suppliers'], queryFn: listSuppliers });
  const options = (q.data ?? []).map(s => ({ label: s.name, value: s.id }));
  return { id: selected[0] ?? null, selected, setSelected, options, loading: q.isLoading, refetch: q.refetch };
}

function BillCapture({ done }: { done: () => void }) {
  const toast = useToast();
  const supplier = useSupplierSelect();
  const photo = usePhoto();
  const { busy, save } = useSave('bill', done);
  const [newName, setNewName] = useState('');
  const [note, setNote] = useState('');
  const [scanning, setScanning] = useState(false);
  const [lines, setLines] = useState<Array<DraftLine & { qtyText: string; costText: string }>>([]);

  const addSupplier = async () => {
    try {
      const made = await createSupplier(newName.trim());
      await supplier.refetch();
      supplier.setSelected([made.id]);
      setNewName('');
    } catch (e) {
      toast.show(errorMessage(e, 'Could not add the supplier'), 'error');
    }
  };

  const onCode = async (code: string) => {
    setScanning(false);
    try {
      const found = (await lookupProducts(code)).exact;
      if (!found) {
        toast.show('No product has that code', 'error');
        return;
      }
      setLines(all =>
        all.some(l => l.variantId === found.variantId)
          ? all.map(l => (l.variantId === found.variantId ? { ...l, qtyText: String(Number(l.qtyText) + 1) } : l))
          : [...all, { variantId: found.variantId, description: `${found.name} ${found.attributesLabel}`.trim(), qty: 1, unitCostPaise: 0, qtyText: '1', costText: '' }],
      );
    } catch (e) {
      toast.show(errorMessage(e, 'Could not look up the code'), 'error');
    }
  };

  const edit = (variantId: string, over: { qtyText?: string; costText?: string }) =>
    setLines(all => all.map(l => (l.variantId === variantId ? { ...l, ...over } : l)));
  const valid = lines.every(l => Number.isInteger(Number(l.qtyText)) && Number(l.qtyText) > 0 && toPaise(l.costText) !== null);

  return (
    <View style={styles.form}>
      <Select label="Supplier" options={supplier.options} selected={supplier.selected} onChange={supplier.setSelected} loading={supplier.loading} clearable />
      {supplier.id ? null : (
        <View style={styles.row}>
          <Field label="Or add a new supplier" value={newName} onChangeText={setNewName} containerStyle={styles.grow} />
          <PrimaryButton label="Add" tone="surface" fullWidth={false} disabled={!newName.trim()} onPress={() => void addSupplier()} />
        </View>
      )}
      {photo.picker}
      {lines.map(l => (
        <View key={l.variantId} style={styles.form}>
          <AppText variant="body">{l.description}</AppText>
          <View style={styles.row}>
            <Field label="Qty" keyboardType="number-pad" value={l.qtyText} onChangeText={v => edit(l.variantId, { qtyText: v })} containerStyle={styles.grow} />
            <Field label="Cost each" prefix="₹" keyboardType="decimal-pad" value={l.costText} onChangeText={v => edit(l.variantId, { costText: v })} containerStyle={styles.grow} />
            <PrimaryButton label="Remove" tone="surface" fullWidth={false} onPress={() => setLines(all => all.filter(x => x.variantId !== l.variantId))} />
          </View>
        </View>
      ))}
      <PrimaryButton label="Scan stock in" icon={<Icon name="barcode-outline" size={18} color={colors.ink} />} tone="surface" onPress={() => setScanning(true)} />
      <Field label="Note" value={note} onChangeText={setNote} />
      <PrimaryButton
        label="Save draft bill"
        loading={busy}
        disabled={(!photo.photo && lines.length === 0) || !valid}
        onPress={() =>
          void save(
            async clientKey =>
              createDraftBill({
                clientKey,
                supplierId: supplier.id,
                attachmentId: await photo.upload(),
                note: note.trim() || null,
                lines: lines.map(l => ({ variantId: l.variantId, description: l.description, qty: Number(l.qtyText), unitCostPaise: toPaise(l.costText)! })),
              }),
            'Draft saved: finish and post it on the web',
          )
        }
      />
      <CodeScannerModal visible={scanning} onClose={() => setScanning(false)} onCode={code => void onCode(code)} />
    </View>
  );
}

function ExpenseCapture({ done, keepsBooks }: { done: () => void; keepsBooks: boolean }) {
  const photo = usePhoto();
  const { busy, save } = useSave('expense', done);
  const [category, setCategory] = useState<ExpenseCategory>('supplies');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  // Without the books, only cash out of the drawer can be recorded.
  const [method, setMethod] = useState<PayMethod>('cash');
  const [fromDrawer, setFromDrawer] = useState(true);
  const paise = toPaise(amount);
  return (
    <View style={styles.form}>
      <Select label="Category" options={EXPENSE_CATEGORIES.map(c => ({ label: c, value: c }))} selected={[category]} onChange={v => v[0] && setCategory(v[0] as ExpenseCategory)} />
      <Field label="Amount" prefix="₹" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Field label="What for" value={description} onChangeText={setDescription} />
      {keepsBooks ? <Method value={method} onChange={setMethod} fromDrawer={fromDrawer} onDrawer={setFromDrawer} /> : (
        <AppText variant="meta">Paid in cash from the drawer.</AppText>
      )}
      {photo.picker}
      <PrimaryButton
        label="Record expense"
        loading={busy}
        disabled={!paise || !description.trim()}
        onPress={() =>
          void save(
            async clientKey =>
              recordExpense({
                clientKey,
                category,
                description: description.trim(),
                amountPaise: paise!,
                expenseDate: istToday(),
                attachmentId: await photo.upload(),
                paid: { method, fromDrawer: method === 'cash' && fromDrawer },
              }),
            'Expense recorded',
          )
        }
      />
    </View>
  );
}

function PaymentCapture({ done }: { done: () => void }) {
  const supplier = useSupplierSelect();
  const { busy, save } = useSave('payment', done);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PayMethod>('upi');
  const [fromDrawer, setFromDrawer] = useState(false);
  const paise = toPaise(amount);
  return (
    <View style={styles.form}>
      <Select label="Supplier" options={supplier.options} selected={supplier.selected} onChange={supplier.setSelected} loading={supplier.loading} />
      <Field label="Amount" prefix="₹" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Method value={method} onChange={setMethod} fromDrawer={fromDrawer} onDrawer={setFromDrawer} />
      <AppText variant="meta">Settles the oldest unpaid bills first; anything more is kept as an advance.</AppText>
      <PrimaryButton
        label="Record payment"
        loading={busy}
        disabled={!paise || !supplier.id}
        onPress={() =>
          void save(
            clientKey =>
              recordPayment({ clientKey, supplierId: supplier.id!, amountPaise: paise!, method, fromDrawer: method === 'cash' && fromDrawer, paidDate: istToday() }),
            'Payment recorded',
          )
        }
      />
    </View>
  );
}

function Method(props: { value: PayMethod; onChange: (m: PayMethod) => void; fromDrawer: boolean; onDrawer: (v: boolean) => void }) {
  return (
    <View style={styles.form}>
      <SegmentedControl
        options={[{ label: 'Cash', value: 'cash' }, { label: 'UPI', value: 'upi' }, { label: 'Bank', value: 'bank' }]}
        value={props.value}
        onChange={props.onChange}
      />
      {props.value === 'cash' ? (
        <View style={styles.row}>
          <AppText variant="body" style={styles.grow}>Taken from the counter drawer</AppText>
          <Switch value={props.fromDrawer} onValueChange={props.onDrawer} />
        </View>
      ) : null}
    </View>
  );
}

export function PurchasesScreen({ navigation }: ScreenProps<'Purchases'>) {
  const { can } = usePermissions();
  const keepsBooks = can('purchases.manage');
  const [mode, setMode] = useState<Mode>(keepsBooks ? 'bill' : 'expense');
  const done = () => navigation.goBack();
  return (
    <Screen>
      <View style={styles.header}>
        <ScreenHeader title="Purchases & expenses" onBack={() => navigation.goBack()} />
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {keepsBooks ? (
          <SegmentedControl<Mode>
            options={[{ label: 'Bill', value: 'bill' }, { label: 'Expense', value: 'expense' }, { label: 'Payment', value: 'payment' }]}
            value={mode}
            onChange={setMode}
          />
        ) : null}
        {mode === 'bill' ? <BillCapture done={done} /> : null}
        {mode === 'expense' ? <ExpenseCapture done={done} keepsBooks={keepsBooks} /> : null}
        {mode === 'payment' ? <PaymentCapture done={done} /> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg },
  body: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.canvas },
  form: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', gap: spacing.sm },
  grow: { flex: 1, minWidth: 90 },
});
