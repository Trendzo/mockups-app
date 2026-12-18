import { http, postMultipart, unwrapEnvelope } from './client';
import { normalizeAuthError } from './auth';
import {
  AdjustStockInput,
  BestSeller,
  CatalogBrand,
  CatalogCategory,
  CreateListingInput,
  DeadStockRow,
  DefaultVariantInput,
  InventoryFlag,
  InventoryPage,
  InventoryReservation,
  Listing,
  ListingStatus,
  PatchVariantInput,
  SizeScale,
  StockAdjustment,
  UpdateListingInput,
  Variant,
  VariantGroup,
} from '../types/catalog';

export { uploadImage } from './catalog';

/** Run a request, unwrap the { success, data } envelope, normalize errors. */
async function req<T>(fn: () => Promise<{ data: unknown }>): Promise<T> {
  try {
    const res = await fn();
    return unwrapEnvelope<T>(res.data);
  } catch (e) {
    throw normalizeAuthError(e);
  }
}

// ---- Metadata (public) --------------------------------------------------
export const getCatalogCategories = (gender?: string) =>
  req<CatalogCategory[]>(() =>
    http.get('/catalog/categories', {
      params: { activeOnly: true, ...(gender ? { gender } : {}) },
    }),
  );

export const getCatalogBrands = () =>
  req<CatalogBrand[]>(() => http.get('/catalog/brands', { params: { activeOnly: true } }));

export type ProductReadiness = {
  canSaveDraft: boolean;
  canPublish: boolean;
  draftIssues: Array<{ code: string; field: string; message: string }>;
  publishIssues: Array<{ code: string; field: string; message: string }>;
};

export const getProductReadiness = (id: string) =>
  req<ProductReadiness>(() => http.get(`/retailer/listings/${id}/readiness`));

export type ProductChatMessage = { role: 'user' | 'assistant'; text: string; at: string; imageUrls?: string[] };
export type ProductChatMockupJob = {
  id: string;
  status: 'queued' | 'processing' | 'ready' | 'failed' | 'cancelled' | 'dismissed';
  mode: 'without_model' | 'with_model';
  outputUrls: string[];
  referenceImageUrls: string[];
  errorMessage: string | null;
  /** Absent on an older backend. */
  createdAt?: string;
  /** True when nothing is working on the job any more (queued too long, or no worker). */
  stalled?: boolean;
};

/** A tap on a suggestion chip. The server checks it against the current step and applies it directly. */
export type ProductChatAction =
  | { type: 'answer'; field: string; value: string | number }
  | { type: 'skip'; field: string }
  | { type: 'skip_all' }
  | { type: 'edit'; field: string }
  /** Sizes, price and stock for every colour, in one go. `stock` is one number for all, or per colour per size. */
  | {
    type: 'grid'; sizes: string[]; priceRupees: number; mrpRupees?: number;
    stock: number | Record<string, Record<string, number>>;
  }
  /** The variant builder: the complete colour × size set. Anything not listed is removed from the product. */
  | {
    type: 'variants';
    colors: Array<{ name: string; hex?: string; imageUrls?: string[] }>;
    rows: Array<{ color: string; size: string; priceRupees: number; mrpRupees?: number; stock: number }>;
  };
export type ProductChatChip = { id: string; label: string; action: ProductChatAction };
export type ProductChatPromptKind =
  | 'photos' | 'choice' | 'text' | 'number' | 'list' | 'confirm' | 'review' | 'detected' | 'variantGrid' | 'live';
export type DetectedRow = { key: string; label: string; value: string; ai: boolean; editField: string | null };
export type DetectedColor = { name: string; hex: string | null; heroUrl: string | null; photoCount: number };
/** What the assistant read from the photos, for the "here is what I found" card. */
export type DetectedSpec = {
  rows: DetectedRow[]; colors: DetectedColor[]; photoCount: number; leftoverCount: number;
  /** Photos of other products, left out of this draft; offered to a new chat. */
  leftoverUrls?: string[];
};
export type GridSpec = {
  colors: Array<{ name: string; hex: string | null; photos: string[] }>;
  /** Every photo on the draft, so a colour can be given its own. */
  galleryUrls: string[];
  /** Saved or staged values per colour and size ('' = no colour / no size). */
  cells: Array<{ color: string; size: string; priceRupees: number; mrpRupees: number | null; stock: number }>;
  sizeOptions: string[];
  selectedSizes: string[];
  priceRupees: number | null;
  mrpRupees: number | null;
  stock: Record<string, Record<string, number>>;
};
export type DraftMissing = { id: string; label: string; optional: boolean; action: ProductChatAction | null };
/** The live summary of the product being built. */
export type ProductChatDraft = {
  heroUrl: string | null;
  photoCount: number;
  name: string;
  categoryLabel: string | null;
  gender: 'her' | 'him' | 'unisex' | null;
  pricePaise: { min: number; max: number } | null;
  mrpPaise: number | null;
  colors: DetectedColor[];
  sizes: string[];
  stockTotal: number;
  aiFilled: string[];
  progress: { done: number; total: number };
  missing: DraftMissing[];
};
/** The single next question the assistant is asking, with its chips. Recomputed by the server each turn. */
export type ProductChatPrompt = {
  field: string;
  kind: ProductChatPromptKind;
  chips: ProductChatChip[];
  /** Open the searchable full list for this catalogue. */
  browse: 'category' | 'brand' | null;
  allowSkip: boolean;
  canSkipAll: boolean;
  progress: { done: number; total: number };
  hint: string | null;
  detected?: DetectedSpec | null;
  grid?: GridSpec | null;
};
export type ProductChatSession = {
  id: string;
  listingId: string | null;
  messages: ProductChatMessage[];
  isPublished: boolean;
  /** Published: the chat stays open and edits wait for "Update live product". */
  live?: boolean;
  pending?: { count: number; summary: string[] } | null;
  lastTurnSucceeded: boolean | null;
  readiness: ProductReadiness | null;
  mockupJob: ProductChatMockupJob | null;
  /** Absent on a backend older than the guided flow; the screen then behaves like a plain chat. */
  prompt?: ProductChatPrompt | null;
  /** Absent on a backend older than the photo-first flow. */
  draft?: ProductChatDraft | null;
  /** Session list only: the product's name and cover photo. */
  summary?: { name: string; heroUrl: string | null } | null;
  language?: 'en' | 'hi' | 'hinglish';
};
export const listProductChats = () =>
  req<ProductChatSession[]>(() => http.get('/retailer/product-chat/sessions'));
export const createProductChat = () =>
  req<ProductChatSession>(() => http.post('/retailer/product-chat/sessions'));
export const getProductChat = (id: string) =>
  req<ProductChatSession>(() => http.get(`/retailer/product-chat/sessions/${id}`));
export const sendProductChatMessage = (id: string, body: {
  text: string; imageUrls: string[]; action?: ProductChatAction;
}) => req<ProductChatSession>(() => http.post(`/retailer/product-chat/sessions/${id}/messages`, body));
export const publishProductChat = (id: string) =>
  req<ProductChatSession>(() => http.post(`/retailer/product-chat/sessions/${id}/publish`));
export const applyProductChatChanges = (id: string) =>
  req<ProductChatSession>(() => http.post(`/retailer/product-chat/sessions/${id}/changes/apply`));
export const discardProductChatChanges = (id: string) =>
  req<ProductChatSession>(() => http.post(`/retailer/product-chat/sessions/${id}/changes/discard`));

/** What the voice endpoint returns: an EDITABLE transcript. Nothing is saved to the draft by this call. */
export type VoiceTranscript = { text: string; language: 'en' | 'hi' | 'hinglish' | 'other' };
/** Upload a recorded voice note (AAC) for transcription. The server does not keep the audio. */
export const transcribeProductChat = (id: string, clip: { uri: string; mime?: string }) => {
  const form = new FormData();
  form.append('file', { uri: clip.uri, name: 'voice.aac', type: clip.mime ?? 'audio/aac' } as unknown as Blob);
  return req<VoiceTranscript>(() => postMultipart(`/retailer/product-chat/sessions/${id}/transcribe`, form, { timeout: 60000 })
    .then(data => ({ data })));
};
export const generateProductChatMockups = (id: string, body: {
  mode: 'without_model' | 'with_model'; modelGender?: 'her' | 'him'; sourceImageUrl?: string;
}) => req<ProductChatSession>(() => http.post(`/retailer/product-chat/sessions/${id}/mockups`, body));
export const adoptProductChatMockups = (id: string, imageUrls: string[]) =>
  req<ProductChatSession>(() => http.post(`/retailer/product-chat/sessions/${id}/mockups/adopt`, { imageUrls }));
export const discardProductChatMockups = (id: string) =>
  req<ProductChatSession>(() => http.delete(`/retailer/product-chat/sessions/${id}/mockups`));

/** Size scales for a category (universal scales come back even without one). */
export const getCatalogSizeScales = (categoryId?: string | null) =>
  req<SizeScale[]>(() =>
    http.get('/catalog/size-scales', {
      params: categoryId ? { categoryId } : {},
    }),
  );

/** Turn a brand name into a url-safe slug (e.g. "Nike Air" -> "nike-air"). */
function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Create a brand inline from the product wizard. Create lives on the retailer
 * route `POST /retailer/brands` (the public `/catalog/brands` is GET-only -
 * POSTing there 404s). Always send a slug alongside the name.
 */
export const createBrand = (body: { name: string; slug?: string }) => {
  const name = body.name.trim();
  const payload = { name, slug: body.slug?.trim() || slugify(name) };
  return req<CatalogBrand>(() => http.post('/retailer/brands', payload));
};

// ---- Listings -----------------------------------------------------------
export const getListings = (opts?: { status?: ListingStatus; sort?: string }) =>
  req<Listing[]>(() => http.get('/retailer/listings', { params: opts ?? {} }));

export const getListing = (id: string) =>
  req<Listing>(() => http.get(`/retailer/listings/${id}`));

export const ensureDefaultVariantGroup = (listingId: string) =>
  req<VariantGroup>(() => http.post(`/retailer/listings/${listingId}/default-group`));

export const createListing = (body: CreateListingInput) =>
  req<Listing>(() => http.post('/retailer/listings', body));

export const updateListing = (id: string, body: UpdateListingInput) =>
  req<Listing>(() => http.patch(`/retailer/listings/${id}`, body));

export const deleteListing = (id: string) =>
  req<{ id: string; deleted: boolean }>(() => http.delete(`/retailer/listings/${id}`));

export const bulkStatus = (ids: string[], status: 'active' | 'draft' | 'retired') =>
  req<{ updated: number; skipped: number }>(() =>
    http.post('/retailer/listings/bulk-status', { ids, status }),
  );

// ---- Variants -----------------------------------------------------------
export const setDefaultVariant = (listingId: string, body: DefaultVariantInput) =>
  req<Variant>(() => http.put(`/retailer/listings/${listingId}/default-variant`, body));

export const getVariants = (listingId: string) =>
  req<Variant[]>(() => http.get(`/retailer/listings/${listingId}/variants`));

/** The stock + price editor. */
export const patchVariant = (id: string, body: PatchVariantInput) =>
  req<Variant>(() => http.patch(`/retailer/variants/${id}`, body));

export const deleteVariant = (id: string) =>
  req<{ id: string; deleted: boolean }>(() => http.delete(`/retailer/variants/${id}`));

export const publishVariant = (listingId: string, vid: string) =>
  req<Variant>(() =>
    http.post(`/retailer/listings/${listingId}/variants/${vid}/publish`, {}),
  );

export const skuAvailable = (sku: string, excludeVariantId?: string) =>
  req<{ available: boolean }>(() =>
    http.get('/retailer/variants/sku-available', {
      params: { sku, ...(excludeVariantId ? { excludeVariantId } : {}) },
    }),
  );

// custom-mode variant
export const createCustomVariant = (
  listingId: string,
  body: {
    attributes: Record<string, string>;
    attributesLabel: string;
    sku?: string;
    pricePaise: number;
    compareAtPrice?: number | null;
    stock: number;
    imageUrls?: string[];
  },
) => req<Variant>(() => http.post(`/retailer/listings/${listingId}/variants`, body));

// color_size groups + group variants
export const createGroup = (
  listingId: string,
  body: { name: string; colorHex?: string; sortOrder?: number },
) => req<VariantGroup>(() => http.post(`/retailer/listings/${listingId}/groups`, body));

export const createGroupVariant = (
  listingId: string,
  groupId: string,
  body: {
    size: string;
    sku?: string;
    pricePaise: number;
    compareAtPrice?: number | null;
    stock: number;
    imageUrls?: string[];
  },
) =>
  req<Variant>(() =>
    http.post(`/retailer/listings/${listingId}/groups/${groupId}/variants`, body),
  );

// ---- Inventory ----------------------------------------------------------
export const getInventory = (params: {
  q?: string;
  status?: ListingStatus;
  flag?: InventoryFlag;
  categoryId?: string;
  page?: number;
  pageSize?: number;
}) => req<InventoryPage>(() => http.get('/retailer/inventory', { params }));

export const patchInventorySettings = (lowStockThreshold: number) =>
  req<{ lowStockThreshold: number }>(() =>
    http.patch('/retailer/inventory/settings', { lowStockThreshold }),
  );

/** Who is holding a variant's reserved units (open orders, carts, held bills). */
export const getReservations = (variantId: string, limit = 5) =>
  req<InventoryReservation[]>(() =>
    http.get(`/retailer/inventory/${encodeURIComponent(variantId)}/reservations`, {
      params: { limit },
    }),
  );

/**
 * Stock ledger, newest first (server max 200). `variantId` narrows it to one
 * variant server-side; `from`/`to` are ISO instants.
 */
export const getStockAdjustments = (params: {
  variantId?: string;
  from?: string;
  to?: string;
  limit?: number;
}) =>
  req<StockAdjustment[]>(() =>
    http.get('/retailer/inventory/adjustments', { params: { limit: 200, ...params } }),
  );

/**
 * Correct one variant's on-hand count. Gated by `inventory.adjust` (floor staff
 * have it; they lack `listings.edit`, so they cannot use PATCH /retailer/variants).
 */
export const adjustVariantStock = (variantId: string, body: AdjustStockInput) =>
  req<unknown>(() =>
    http.post(`/retailer/inventory/${encodeURIComponent(variantId)}/adjust`, body),
  );

export const getBestSellers = (days = 30, limit = 10) =>
  req<BestSeller[]>(() =>
    http.get('/retailer/inventory/reports/inventory-health/best-sellers', {
      params: { days, limit },
    }),
  );

/**
 * Dead stock: in-stock variants with no order placed in the last `daysWithoutSale`
 * days (or never). GET /retailer/reports/listings/dead-stock (`reports.view`);
 * the report envelope is `{ rows, meta }`, `limit` is capped at 200 server-side.
 */
export async function getDeadStock(params: {
  daysWithoutSale: number;
  limit?: number;
}): Promise<{ rows: DeadStockRow[]; generatedAtIst?: string }> {
  const data = await req<unknown>(() =>
    http.get('/retailer/reports/listings/dead-stock', {
      params: { daysWithoutSale: params.daysWithoutSale, limit: params.limit ?? 200 },
    }),
  );
  return shapeDeadStock(data);
}

/** Accepts `{ rows, meta }` or a bare array, like the web portal's unwrapRows. */
export function shapeDeadStock(data: unknown): { rows: DeadStockRow[]; generatedAtIst?: string } {
  const rows = Array.isArray(data)
    ? data
    : Array.isArray((data as { rows?: unknown } | null)?.rows)
      ? ((data as { rows: unknown[] }).rows)
      : [];
  const ist = (data as { meta?: { generatedAtIst?: unknown } } | null)?.meta?.generatedAtIst;
  return {
    rows: rows as DeadStockRow[],
    generatedAtIst: typeof ist === 'string' ? ist : undefined,
  };
}
