/** Plain-language names for the guided steps, shown in the progress header. */
export const STEP_LABELS: Record<string, string> = {
  photos: 'Photos', category: 'Category', gender: 'Who it is for', name: 'Name', description: 'Description',
  copy: 'Name and description', structure: 'Colours and sizes', colors: 'Colours', sizes: 'Sizes',
  price: 'Price', stock: 'Stock', policy: 'Return policy', brand: 'Brand', mrp: 'MRP',
  occasion: 'Occasion', ageGroups: 'Age group', mockups: 'Mockups', review: 'Review',
};

/** Steps that can be skipped; everything else is needed to publish. */
export const OPTIONAL_STEPS = new Set(['brand', 'mrp', 'occasion', 'ageGroups', 'mockups']);

export function progressLabel(field: string, done: number, total: number): string {
  if (field === 'review') return 'All set. Review and publish';
  const name = STEP_LABELS[field] ?? field;
  if (OPTIONAL_STEPS.has(field)) return `Optional · ${name}`;
  return `Step ${Math.min(done + 1, total)} of ${total} · ${name}`;
}
