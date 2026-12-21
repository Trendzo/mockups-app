import { getJson, isMock, postJson, unwrapEnvelope } from './client';
import { CreateMockupsInput, MockupsResult, NamedImage, ProductCopy } from '../types/api';
import { toProductCopy } from '../utils/aiCopy';
import { Mode, ModelGender } from '../types/enums';
import { uploadImage } from './catalog';
import { mockMockups } from './mock';
import type { UploadFile } from '../utils/image';

/*
 * Every call here sends `withCopy: false`. The server can draft listing copy
 * (name + descriptions) on /mockups, but these mockups are generated from a
 * photo of an EXISTING product/variant (often one colour of it) - the listing's
 * copy comes from the submission / bulk flows instead, so asking for it here
 * would only spend a text-model call.
 */

/**
 * Same POST /retailer/ai-catalog-beta/mockups, but from an already-hosted
 * apparel URL (e.g. a listing gallery photo) - no re-upload. Used by the
 * variant screen's "generate images" cards.
 */
export async function createMockupsFromUrl(
  apparelUrl: string,
  mode: Mode,
  modelGender?: ModelGender,
): Promise<NamedImage[]> {
  if (isMock()) {
    const r = await mockMockups({ apparel: { uri: apparelUrl } } as CreateMockupsInput);
    return mode === Mode.WithModel ? r.model : r.product;
  }
  const body: Record<string, unknown> = {
    mode,
    apparelImageUrls: [apparelUrl],
    withCopy: false,
  };
  if (mode === Mode.WithModel && modelGender) body.modelGender = modelGender;
  const res = await postJson<unknown>('/retailer/ai-catalog-beta/mockups', body);
  return unwrapEnvelope<{ printed: string | null; images: NamedImage[] }>(res).images;
}

/**
 * POST /retailer/ai-catalog-beta/mockups (closetx). Stateless - no DB row.
 * One `mode` per call, so for both product + model we call twice and merge.
 * Returns { printed, images:[{name,url}] }.
 */
export async function createMockups(
  input: CreateMockupsInput,
): Promise<MockupsResult> {
  if (isMock()) return mockMockups(input);

  const apparelUrl = await uploadImage(input.apparel);
  const designUrl = input.design ? await uploadImage(input.design) : undefined;
  const patternUrl = input.pattern ? await uploadImage(input.pattern) : undefined;
  const logoUrl = input.logo ? await uploadImage(input.logo) : undefined;
  const tagUrl = input.tag ? await uploadImage(input.tag) : undefined;

  const call = async (mode: Mode) => {
    const body: Record<string, unknown> = {
      mode,
      apparelImageUrls: [apparelUrl],
      withCopy: false,
    };
    if (designUrl) body.designImageUrl = designUrl;
    if (patternUrl) body.patternCloseupUrl = patternUrl;
    if (logoUrl) body.logoCloseupUrl = logoUrl;
    if (tagUrl) body.tagLabelUrl = tagUrl;
    if (mode === Mode.WithModel && input.modelGender) {
      body.modelGender = input.modelGender;
    }
    if (input.only?.length) body.only = input.only;
    const res = await postJson<unknown>(
      '/retailer/ai-catalog-beta/mockups',
      body,
    );
    return unwrapEnvelope<{ printed: string | null; images: NamedImage[] }>(res);
  };

  const wantProduct = input.views !== 'model';
  const wantModel = input.views !== 'product';

  const product = wantProduct ? await call(Mode.WithoutModel) : null;
  const model = wantModel ? await call(Mode.WithModel) : null;

  return {
    jobId: '',
    printed: product?.printed ?? model?.printed ?? null,
    product: product?.images ?? [],
    model: model?.images ?? [],
  };
}

/**
 * What the server wants "create with AI photos" to do. `skipMockupGeneration` is an operator
 * switch on the backend: when set, the retailer's own photos are used and only the product details
 * are read from them. Fails closed to normal generation (also in mock mode).
 */
export async function getMockupConfig(): Promise<{ skipMockupGeneration: boolean }> {
  if (isMock()) return { skipMockupGeneration: false };
  try {
    const res = await getJson<unknown>('/retailer/ai-catalog-beta/config');
    const data = unwrapEnvelope<{ skipMockupGeneration?: unknown }>(res);
    return { skipMockupGeneration: data.skipMockupGeneration === true };
  } catch {
    return { skipMockupGeneration: false };
  }
}

/**
 * "Skip generation": upload the retailer's own photos and ask the server for the drafted name and
 * descriptions only (POST /retailer/ai-catalog-beta/copy) - no mockups are generated. Returns the
 * hosted URLs of the garment photos (front, back) to use as the gallery, and the copy (null when
 * the model could not read the photos).
 */
export async function generateCopyFromPhotos(input: {
  apparel: UploadFile;
  apparelBack?: UploadFile;
  pattern?: UploadFile;
  logo?: UploadFile;
  tag?: UploadFile;
}): Promise<{ urls: string[]; copy: ProductCopy | null }> {
  if (isMock()) return { urls: [input.apparel.uri], copy: null };
  const frontUrl = await uploadImage(input.apparel);
  const backUrl = input.apparelBack ? await uploadImage(input.apparelBack) : undefined;
  const patternUrl = input.pattern ? await uploadImage(input.pattern) : undefined;
  const logoUrl = input.logo ? await uploadImage(input.logo) : undefined;
  const tagUrl = input.tag ? await uploadImage(input.tag) : undefined;
  const body: Record<string, unknown> = { mode: Mode.WithoutModel, apparelImageUrls: [frontUrl] };
  if (backUrl) body.apparelBackImageUrl = backUrl;
  if (patternUrl) body.patternCloseupUrl = patternUrl;
  if (logoUrl) body.logoCloseupUrl = logoUrl;
  if (tagUrl) body.tagLabelUrl = tagUrl;
  const res = await postJson<unknown>('/retailer/ai-catalog-beta/copy', body);
  const { copy } = unwrapEnvelope<{ copy?: unknown }>(res);
  return { urls: [frontUrl, ...(backUrl ? [backUrl] : [])], copy: toProductCopy(copy) };
}

/**
 * Generate mockups from an ALREADY-HOSTED apparel URL (e.g. `listing.galleryUrls[0]`)
 * - no upload hop. One `mode` per call. Used by the variant image flow, which
 * attaches the returned `{name,url}` images to a variant's `imageUrls`.
 */
export async function generateMockupsFromUrl(input: {
  apparelImageUrl: string;
  mode: Mode;
  modelGender?: ModelGender;
}): Promise<NamedImage[]> {
  if (isMock()) {
    const model = input.mode === Mode.WithModel;
    return [
      { name: model ? 'model-front-studio' : 'front', url: input.apparelImageUrl },
      { name: model ? 'model-three-quarter' : 'back', url: input.apparelImageUrl },
    ];
  }

  const body: Record<string, unknown> = {
    mode: input.mode,
    apparelImageUrls: [input.apparelImageUrl],
    withCopy: false,
  };
  if (input.mode === Mode.WithModel && input.modelGender) {
    body.modelGender = input.modelGender;
  }
  const res = await postJson<unknown>('/retailer/ai-catalog-beta/mockups', body);
  return unwrapEnvelope<{ printed: string | null; images: NamedImage[] }>(res).images;
}
