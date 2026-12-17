import { categoryFromName, genderFromName, autofillBasics } from '../src/utils/autofillBasics';
import type { CatalogCategory } from '../src/types/catalog';

const cat = (id: string, label: string, gender: CatalogCategory['gender']): CatalogCategory =>
  ({ id, slug: id, label, gender, isLeaf: true });
const cats = [
  cat('k', 'Kurtas', 'unisex'), cat('sk', 'Short Kurtas', 'him'), cat('t', 'T-Shirts', 'unisex'),
  cat('wk', 'Kurtis', 'her'),
];

describe('genderFromName', () => {
  it('reads the gender the name states', () => {
    expect(genderFromName('Men Olive Green Textured Short Kurta')).toEqual(['him']);
    expect(genderFromName("Women's Linen Shirt")).toEqual(['her']);
    expect(genderFromName('Unisex Hoodie')).toEqual(['her', 'him']);
    expect(genderFromName('Olive Kurta')).toBeNull();
  });
});

describe('categoryFromName', () => {
  it('prefers the longest matching label and respects gender', () => {
    expect(categoryFromName('Men Olive Green Textured Short Kurta', cats, ['him'])?.id).toBe('sk');
    expect(categoryFromName('Olive Kurta', cats, null)?.id).toBe('k');
    expect(categoryFromName('Plain Cotton T Shirt', cats, null)?.id).toBe('t');
    expect(categoryFromName('Mystery Item', cats, null)).toBeNull();
  });
});

describe('autofillBasics', () => {
  it('fills blanks only and never overwrites a choice', () => {
    const d: any = {
      name: 'Men Olive Green Textured Short Kurta', genders: [], categoryId: null,
      setGenders(g: any) { this.genders = g; }, setBasics(p: any) { this.categoryId = p.categoryId; },
    };
    expect(autofillBasics(d, cats, null)).toEqual(['gender', 'category']);
    expect(d.genders).toEqual(['him']);
    expect(d.categoryId).toBe('sk');
    d.categoryId = 'k';
    expect(autofillBasics(d, cats, null)).toEqual([]);
    expect(d.categoryId).toBe('k');
  });
});
