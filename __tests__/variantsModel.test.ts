import type { GridSpec } from '../src/api/catalogManagement';
import {
  initialState, setCells, summaryLabel, toAction, totals, withAll,
} from '../src/screens/ProductChat/variantsModel';

const grid = (over: Partial<GridSpec> = {}): GridSpec => ({
  colors: [], galleryUrls: [], cells: [], sizeOptions: ['S', 'M', 'L'], selectedSizes: [],
  priceRupees: null, mrpRupees: null, stock: {}, ...over,
});

describe('variant builder model', () => {
  it('a product with no colours and no sizes is one cell', () => {
    const s = { ...initialState(grid()), priceAll: '999', stockAll: '7' };
    expect(totals(s)).toEqual({ variants: 1, pieces: 7, unpriced: 0 });
    expect(toAction(s)).toMatchObject({ colors: [], rows: [{ color: '', size: '', priceRupees: 999, stock: 7 }] });
  });

  it('refuses to save while a cell has no price', () => {
    const s = initialState(grid({ selectedSizes: ['S', 'M'] }));
    expect(totals(s).unpriced).toBe(2);
    expect(toAction(s)).toBeNull();
  });

  it('2 colours x 3 sizes with a different XL price resolves to 6 explicit rows', () => {
    let s = initialState(grid({
      colors: [{ name: 'Red', hex: '#D32F2F', photos: ['a'] }, { name: 'Blue', hex: null, photos: [] }],
      selectedSizes: ['S', 'M', 'XL'],
    }));
    s = withAll(s, { priceAll: '799' });
    s = withAll(s, { stockAll: '5' });
    s = setCells(s, { size: 'XL' }, { price: '899', stock: '5' });
    const action = toAction(s)!;
    expect(action.rows).toHaveLength(6);
    expect(action.rows.filter(r => r.size === 'XL').map(r => r.priceRupees)).toEqual([899, 899]);
    expect(action.rows.filter(r => r.size !== 'XL').every(r => r.priceRupees === 799)).toBe(true);
    expect(action.colors[0]).toMatchObject({ name: 'Red', hex: '#D32F2F', imageUrls: ['a'] });
    expect(summaryLabel(s)).toBe('6 variants · 30 pieces');
  });

  it('"for all" overwrites hand-set values of that field only', () => {
    let s = initialState(grid({ selectedSizes: ['S', 'M'] }));
    s = withAll(s, { priceAll: '500' });
    s = setCells(s, { size: 'M' }, { price: '600', stock: '1' });
    s = withAll(s, { priceAll: '700' });
    expect(toAction(s)!.rows.map(r => [r.priceRupees, r.stock])).toEqual([[700, 10], [700, 1]]);
  });

  it('reopens a saved product with its own values as hand-set cells', () => {
    const s = initialState(grid({
      colors: [{ name: 'Red', hex: null, photos: [] }], selectedSizes: ['S', 'M'],
      cells: [
        { color: 'Red', size: 'S', priceRupees: 799, mrpRupees: null, stock: 4 },
        { color: 'Red', size: 'M', priceRupees: 899, mrpRupees: null, stock: 4 },
      ],
    }));
    expect(toAction(s)!.rows.map(r => r.priceRupees)).toEqual([799, 899]);
  });
});
