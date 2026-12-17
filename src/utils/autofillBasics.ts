import type { CatalogCategory } from '../types/catalog';

export type Gender = 'her' | 'him';

const WOMEN = /\b(women|womens|woman|ladies|lady|girls?|female)\b/i;
const MEN = /\b(men|mens|man|boys?|male)\b/i;
const UNISEX = /\bunisex\b/i;

/** Gender the product name states ("Men Olive Kurta"), else null. */
export function genderFromName(name: string): Gender[] | null {
  const text = name.replace(/'/g, '');
  if (UNISEX.test(text)) return ['her', 'him'];
  const w = WOMEN.test(text);
  const m = MEN.test(text);
  if (w && m) return ['her', 'him'];
  if (w) return ['her'];
  if (m) return ['him'];
  return null;
}

const singular = (w: string) =>
  w.length > 3 && w.endsWith('ies') ? `${w.slice(0, -3)}y`
    : w.length > 3 && w.endsWith('es') && /(ch|sh|x|ss)es$/.test(w) ? w.slice(0, -2)
      : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
const tokens = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(singular);

/**
 * Best leaf category whose label appears (as a word run) in the product name. Prefers the
 * longest label ("Short Kurta" over "Kurta"). Only categories the chosen gender can use
 * are considered. Null when nothing matches — a wrong guess is worse than a blank.
 */
export function categoryFromName(
  name: string,
  categories: CatalogCategory[],
  genders: Gender[] | null,
): CatalogCategory | null {
  const gender = !genders?.length ? null : genders.length >= 2 ? 'unisex' : genders[0]!;
  const nameTokens = tokens(name);
  const has = (needle: string[]) => {
    if (!needle.length) return false;
    for (let i = 0; i + needle.length <= nameTokens.length; i++) {
      if (needle.every((t, j) => nameTokens[i + j] === t)) return true;
    }
    return false;
  };
  let best: { cat: CatalogCategory; score: number } | null = null;
  for (const c of categories) {
    if (!(c.isLeaf ?? true)) continue;
    if (gender && c.gender && c.gender !== gender && c.gender !== 'unisex') continue;
    const t = tokens(c.label);
    if (!has(t)) continue;
    const score = t.length * 10 + (gender && c.gender === gender ? 1 : 0);
    if (!best || score > best.score) best = { cat: c, score };
  }
  return best?.cat ?? null;
}

type DraftApi = {
  name: string;
  genders: Gender[];
  categoryId: string | null;
  setGenders: (g: Gender[]) => void;
  setBasics: (p: { categoryId: string | null }) => void;
};

/**
 * Fill the blank gender / category of a draft from its name (and the shoot's model gender).
 * Never overwrites what the retailer already chose. Returns which fields it filled.
 */
export function autofillBasics(
  d: DraftApi,
  categories: CatalogCategory[],
  shootGender: Gender[] | null,
): Array<'gender' | 'category'> {
  const filled: Array<'gender' | 'category'> = [];
  let genders: Gender[] = d.genders;
  if (!genders.length) {
    const g = genderFromName(d.name) ?? shootGender;
    if (g?.length) { genders = g; d.setGenders(g); filled.push('gender'); }
  }
  if (!d.categoryId) {
    const cat = categoryFromName(d.name, categories, genders.length ? genders : null);
    if (cat) {
      d.setBasics({ categoryId: cat.id });
      filled.push('category');
      // No gender yet but the category is gendered: that is the product's gender.
      if (!genders.length && (cat.gender === 'her' || cat.gender === 'him')) {
        d.setGenders([cat.gender]);
        filled.push('gender');
      }
    }
  }
  return filled;
}
