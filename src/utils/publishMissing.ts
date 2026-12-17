import type { useProductDraft } from '../store/productDraft';
import { parseRupeesToPaise } from './money';

type Draft = ReturnType<typeof useProductDraft.getState>;

export type MissingField =
  | 'name' | 'category' | 'gender' | 'images' | 'price'
  | 'variants' | 'description' | 'descriptionLong';

export type MissingItem = {
  field: MissingField;
  label: string;
  /** Wizard step that owns the field: 1 Basics, 2 Variants, 3 Details. */
  step: 1 | 2 | 3;
};

/**
 * Client mirror of the backend's publish readiness (product-readiness.ts) computed
 * straight from the in-progress draft, so it works before anything is saved. The
 * server stays the final authority at publish time.
 */
export function publishMissing(d: Draft): MissingItem[] {
  const out: MissingItem[] = [];
  if (!d.name.trim()) out.push({ field: 'name', label: 'Product name', step: 1 });
  if (!d.categoryId) out.push({ field: 'category', label: 'Category', step: 1 });
  if (!d.genders.length) out.push({ field: 'gender', label: 'Gender', step: 1 });
  if (!d.gallery.length) out.push({ field: 'images', label: 'At least one image', step: 1 });
  const base = parseRupeesToPaise(d.basePrice);
  if (d.variantMode === 'single') {
    if (base == null || base <= 0) out.push({ field: 'price', label: 'Selling price', step: 1 });
  } else {
    const priced = d.colors.some((c) => c.sizes.some((r) => {
      const p = parseRupeesToPaise(r.price || d.basePrice);
      return !!r.size.trim() && p != null && p > 0;
    }));
    if (!priced) out.push({ field: 'variants', label: 'A size with a price', step: 2 });
  }
  if (!d.description.trim()) out.push({ field: 'description', label: 'Short description', step: 3 });
  if (!d.descriptionLong.trim()) out.push({ field: 'descriptionLong', label: 'Full description', step: 3 });
  return out;
}

/** Pending count per wizard step: [Basics, Variants, Details]. */
export function missingPerStep(items: MissingItem[]): [number, number, number] {
  const n: [number, number, number] = [0, 0, 0];
  for (const i of items) n[i.step - 1]! += 1;
  return n;
}
