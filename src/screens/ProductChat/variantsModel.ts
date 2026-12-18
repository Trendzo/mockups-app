import type { GridSpec, ProductChatAction } from '../../api/catalogManagement';

/** The colours a retailer can add in one tap; anything else is typed. */
export const PALETTE: Array<{ name: string; hex: string }> = [
  { name: 'Black', hex: '#111111' }, { name: 'White', hex: '#F5F5F5' }, { name: 'Red', hex: '#D32F2F' },
  { name: 'Maroon', hex: '#7B1E2B' }, { name: 'Pink', hex: '#F06292' }, { name: 'Orange', hex: '#F57C00' },
  { name: 'Yellow', hex: '#FBC02D' }, { name: 'Green', hex: '#388E3C' }, { name: 'Olive', hex: '#6B7A2F' },
  { name: 'Blue', hex: '#1976D2' }, { name: 'Navy', hex: '#1F2A56' }, { name: 'Purple', hex: '#7B1FA2' },
  { name: 'Beige', hex: '#D9C7A3' }, { name: 'Brown', hex: '#6D4C41' }, { name: 'Grey', hex: '#9E9E9E' },
];

export const FALLBACK_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const DEFAULT_STOCK = 10;

export type BuilderColor = { name: string; hex: string | null; photos: string[] };
/** Cell values the retailer set by hand; every other cell follows "for all". */
export type CellOverride = { price?: string; stock?: string };
export type BuilderState = {
  colors: BuilderColor[];
  sizes: string[];
  priceAll: string;
  mrpAll: string;
  stockAll: string;
  overrides: Record<string, CellOverride>;
};

export const cellKey = (color: string, size: string) => `${color.toLowerCase()}\u0000${size.toLowerCase()}`;
export const wholeNumber = (text: string) => { const n = Number(text.replace(/[^0-9]/g, '')); return Number.isFinite(n) ? n : 0; };
export const money = (text: string) => { const n = Number(text.replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0; };

/** Start from what the product already has (saved variants or the photo-detected colours). */
export function initialState(grid: GridSpec): BuilderState {
  const first = grid.cells[0];
  const priceAll = first ? String(first.priceRupees) : grid.priceRupees ? String(grid.priceRupees) : '';
  const stockAll = first ? String(first.stock) : String(DEFAULT_STOCK);
  const overrides: Record<string, CellOverride> = {};
  for (const cell of grid.cells) {
    const o: CellOverride = {};
    if (String(cell.priceRupees) !== priceAll) o.price = String(cell.priceRupees);
    if (String(cell.stock) !== stockAll) o.stock = String(cell.stock);
    if (o.price !== undefined || o.stock !== undefined) overrides[cellKey(cell.color, cell.size)] = o;
  }
  const sizes = grid.selectedSizes.length ? grid.selectedSizes
    : [...new Set(grid.cells.map(c => c.size).filter(Boolean))];
  return {
    colors: grid.colors.map(c => ({ name: c.name, hex: c.hex, photos: c.photos })),
    sizes, priceAll, mrpAll: grid.mrpRupees ? String(grid.mrpRupees) : '', stockAll, overrides,
  };
}

/** The colour × size cells the card shows ('' means "no colour" / "one size"). */
export function cellList(state: BuilderState): Array<{ color: string; size: string }> {
  const colorNames = state.colors.length ? state.colors.map(c => c.name) : [''];
  const sizeNames = state.sizes.length ? state.sizes : [''];
  return colorNames.flatMap(color => sizeNames.map(size => ({ color, size })));
}

export const priceOf = (state: BuilderState, color: string, size: string) =>
  state.overrides[cellKey(color, size)]?.price ?? state.priceAll;
export const stockOf = (state: BuilderState, color: string, size: string) =>
  state.overrides[cellKey(color, size)]?.stock ?? state.stockAll;

export function totals(state: BuilderState) {
  const cells = cellList(state);
  return {
    variants: cells.length,
    pieces: cells.reduce((sum, c) => sum + wholeNumber(stockOf(state, c.color, c.size)), 0),
    unpriced: cells.filter(c => !(money(priceOf(state, c.color, c.size)) > 0)).length,
  };
}

/** The complete, resolved set the server saves. Null while any cell still has no price. */
export function toAction(state: BuilderState): Extract<ProductChatAction, { type: 'variants' }> | null {
  if (totals(state).unpriced > 0) return null;
  const mrp = money(state.mrpAll);
  return {
    type: 'variants',
    colors: state.colors.map(c => ({
      name: c.name, ...(c.hex && /^#[0-9a-fA-F]{6}$/.test(c.hex) && { hex: c.hex }), imageUrls: c.photos,
    })),
    rows: cellList(state).map(c => ({
      color: c.color, size: c.size, priceRupees: money(priceOf(state, c.color, c.size)),
      ...(mrp > 0 && { mrpRupees: mrp }), stock: wholeNumber(stockOf(state, c.color, c.size)),
    })),
  };
}

export const summaryLabel = (state: BuilderState): string => {
  const t = totals(state);
  return `${t.variants} variant${t.variants === 1 ? '' : 's'} · ${t.pieces} piece${t.pieces === 1 ? '' : 's'}`;
};

/** Change one cell, or a whole colour / size / everything with the same value. */
export function setCells(
  state: BuilderState, scope: { color?: string; size?: string }, value: CellOverride,
): BuilderState {
  const overrides = { ...state.overrides };
  for (const cell of cellList(state)) {
    if (scope.color !== undefined && cell.color !== scope.color) continue;
    if (scope.size !== undefined && cell.size !== scope.size) continue;
    const key = cellKey(cell.color, cell.size);
    overrides[key] = { ...overrides[key], ...value };
  }
  return { ...state, overrides };
}

/** "For all" means all: it overwrites the hand-set values of that one field. */
export function withAll(state: BuilderState, patch: { priceAll?: string; stockAll?: string; mrpAll?: string }): BuilderState {
  const overrides: Record<string, CellOverride> = {};
  for (const [key, o] of Object.entries(state.overrides)) {
    const next: CellOverride = { ...o };
    if (patch.priceAll !== undefined) delete next.price;
    if (patch.stockAll !== undefined) delete next.stock;
    if (next.price !== undefined || next.stock !== undefined) overrides[key] = next;
  }
  return { ...state, ...patch, overrides };
}
