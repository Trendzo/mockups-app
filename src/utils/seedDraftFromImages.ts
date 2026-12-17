import { getCatalogCategories } from '../api/catalogManagement';
import { useProductDraft, type AiCopyField } from '../store/productDraft';
import { useCaptureDraft } from '../store/captureDraft';
import { Mode } from '../types/enums';
import type { ProductCopy } from '../types/api';
import { autofillBasics } from './autofillBasics';

/**
 * Put images into the product draft (keeping an in-progress draft when the retailer detoured
 * here from the wizard, otherwise starting a fresh one), then fill the blanks the AI copy and the
 * name/shoot imply: name, descriptions, gender, category. Never overwrites what is already set.
 * The caller navigates to the Review step afterwards. Returns the copy fields it filled.
 */
export async function seedDraftFromImages(urls: string[], copy?: ProductCopy | null): Promise<AiCopyField[]> {
  const draft = useProductDraft.getState();
  if (draft.pendingMockup) {
    draft.addGalleryUrls(urls);
    draft.setPendingMockup(false);
  } else {
    draft.startCreate();
    draft.addGalleryUrls(urls);
  }
  const filled = useProductDraft.getState().applyAiCopy(copy);
  const cfg = useCaptureDraft.getState().config;
  const shootGender = cfg.mode === Mode.WithModel && cfg.modelGender ? [cfg.modelGender] : null;
  let categories: Awaited<ReturnType<typeof getCatalogCategories>> = [];
  try {
    categories = await getCatalogCategories();
  } catch {
    /* gender can still be filled from the name */
  }
  autofillBasics(useProductDraft.getState(), categories, shootGender);
  return filled;
}
