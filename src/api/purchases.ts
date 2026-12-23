/** Quick captures for the store's books (`/retailer/finance`). The full screens are in the web portal. */
import { postJson, postMultipart, unwrapEnvelope } from './client';
import { http, req } from './request';

export const EXPENSE_CATEGORIES = [
  'rent', 'utilities', 'salaries', 'freight', 'packaging', 'repairs', 'marketing', 'supplies', 'fees', 'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type PayMethod = 'cash' | 'upi' | 'bank';

export type Supplier = { id: string; name: string; gstin: string | null };
export type PickedPhoto = { uri: string; name: string; type: string };
export type DraftLine = { variantId: string; description: string; qty: number; unitCostPaise: number };

export const istToday = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

export const listSuppliers = () => req<Supplier[]>(() => http.get('/retailer/finance/suppliers'));

export const createSupplier = async (name: string) =>
  unwrapEnvelope<Supplier>(await postJson('/retailer/finance/suppliers', { name }));

export async function uploadAttachment(photo: PickedPhoto): Promise<string> {
  const form = new FormData();
  form.append('file', photo as unknown as Blob);
  return unwrapEnvelope<{ id: string }>(await postMultipart('/retailer/finance/attachments', form)).id;
}

/** A draft bill: finished and posted later on the web. */
export const createDraftBill = (body: {
  clientKey: string;
  supplierId: string | null;
  attachmentId: string | null;
  note: string | null;
  lines: DraftLine[];
}) => postJson('/retailer/finance/purchase-bills', body);

export const recordExpense = (body: {
  clientKey: string;
  category: ExpenseCategory;
  description: string;
  amountPaise: number;
  expenseDate: string;
  attachmentId: string | null;
  paid: { method: PayMethod; fromDrawer: boolean };
}) => postJson('/retailer/finance/expenses', body);

/** Without `allocations` the server settles the oldest due bills first and keeps the rest as an advance. */
export const recordPayment = (body: {
  clientKey: string;
  supplierId: string;
  amountPaise: number;
  method: PayMethod;
  fromDrawer: boolean;
  paidDate: string;
}) => postJson('/retailer/finance/payments', body);

export type ProfitSummary = {
  netSalesPaise: number;
  grossMarginPaise: number;
  platformFeesPaise: number;
  expensesPaise: number;
  writeOffPaise: number;
  operatingProfitPaise: number;
  uncostedUnits: number;
};

export const getProfit = (from: string, to: string) =>
  req<ProfitSummary>(() => http.get('/retailer/finance/profit', { params: { from, to } }));
