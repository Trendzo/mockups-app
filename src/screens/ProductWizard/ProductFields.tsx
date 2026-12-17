import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  AppText,
  Field,
  Icon,
  PressableScale,
  PrimaryButton,
  Select,
  useToast,
} from '../../components';
import { useCatalogBrands, useCatalogCategories, useCreateBrand } from '../../api/catalogHooks';
import { useProductDraft } from '../../store/productDraft';
import { useCaptureDraft } from '../../store/captureDraft';
import { AGE_GROUP_VALUES, ListingPolicy } from '../../types/catalog';
import { colors, radii, spacing } from '../../theme/theme';
import { publishMissing } from '../../utils/publishMissing';
import { pickAndUploadImages } from './pickImages';
import { SortableGallery } from './SortableGallery';
import { AiCopyHint } from './AiCopyHint';

/**
 * The wizard's editable field groups, shared by the step screens and the single-page Review so
 * every field is edited the same way (and highlighted the same way) wherever it appears.
 */

// Unisex = both genders on the listing (['her','him']).
const GENDER_PILLS: { value: 'her' | 'him' | 'unisex'; label: string }[] = [
  { value: 'her', label: 'Women' },
  { value: 'him', label: 'Men' },
  { value: 'unisex', label: 'Unisex' },
];
const MAX_IMAGES = 20;
const REQ = 'Required to publish';
const OCCASIONS = ['Casual', 'Formal', 'Party', 'Sport', 'Festive'];
const POLICIES: { value: ListingPolicy; label: string }[] = [
  { value: 'return', label: 'Return' },
  { value: 'replace', label: 'Replace' },
  { value: 'final_sale', label: 'Final sale' },
];

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
/** Smooth height expand/collapse when toggling inline sections. */
const easeLayout = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

/** Required-to-publish fields, highlighted only after the retailer asked what is missing. */
function useNeeded() {
  const d = useProductDraft();
  return new Set(d.showMissing ? publishMissing(d).map((m) => m.field) : []);
}

/** Name, brand, category, gender and pricing (plus stock for a single product on request). */
export function BasicInfoFields({ showStock = false }: { showStock?: boolean }) {
  const toast = useToast();
  const brandsQ = useCatalogBrands();
  const categoriesQ = useCatalogCategories();
  const createBrand = useCreateBrand();
  const d = useProductDraft();
  const need = useNeeded();
  const [brandOpen, setBrandOpen] = useState(false);
  const [newBrand, setNewBrand] = useState('');

  const brandOptions = (brandsQ.data ?? []).map((b) => ({ value: b.id, label: b.name }));

  // Same rule as the web wizard: a gendered category shows only for its gender;
  // unisex categories always show. Both pills on = a unisex product. No pill
  // picked yet = show everything so the user isn't blocked on field order.
  const gender: 'her' | 'him' | 'unisex' | null =
    d.genders.length >= 2 ? 'unisex' : d.genders[0] ?? null;

  // The taxonomy is two levels, and a listing belongs on a LEAF — a product filed
  // under "Tops" instead of "Tops › T-Shirts" never shows up in the app's browse
  // tiles. So only leaves are offered, each qualified by its parent: leaf labels
  // repeat across the tree ("Jeans" under both Bottoms and Denim, "Shorts" in four
  // places) and would otherwise be indistinguishable rows in the sheet.
  const allCategories = categoriesQ.data ?? [];
  const parentById = new Map(allCategories.map((c) => [c.id, c]));
  const visibleCategories = allCategories.filter(
    (c) => !gender || c.gender === gender || c.gender === 'unisex',
  );
  const leaves = visibleCategories.filter((c) => c.isLeaf ?? true);
  const categoryOptions = leaves
    .map((c) => {
      const parent = c.parentId ? parentById.get(c.parentId) : undefined;
      return {
        value: c.id,
        label: parent ? `${parent.label} › ${c.label}` : c.label,
        sort: [parent?.sortOrder ?? 0, c.sortOrder ?? 0] as const,
      };
    })
    .sort((a, b) => a.sort[0] - b.sort[0] || a.sort[1] - b.sort[1] || a.label.localeCompare(b.label))
    .map(({ value, label }) => ({ value, label }));

  // A gender change can hide the chosen category - drop it so the draft never
  // carries a category the picker no longer offers. Checked against the leaves,
  // since those are the only selectable rows.
  useEffect(() => {
    if (!categoriesQ.data || !d.categoryId) return;
    if (!leaves.some((c) => c.id === d.categoryId)) {
      d.setBasics({ categoryId: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gender, categoriesQ.data, d.categoryId]);

  const onCreateBrand = async () => {
    const name = newBrand.trim();
    if (!name) return;
    try {
      const brand = await createBrand.mutateAsync({ name });
      d.setBasics({ brandId: brand.id });
      easeLayout();
      setBrandOpen(false);
      setNewBrand('');
      toast.show('Brand created', 'success');
    } catch (e: any) {
      // Log the full server error (status + raw body) so the failure is visible.
      console.error(
        `[createBrand] POST /catalog/brands failed → ${e?.status ?? '?'}: ${e?.message}`,
        e?.detail ?? e,
      );
      const detail = e?.detail ? ` - ${e.detail}` : '';
      toast.show(`${e?.message ?? 'Could not create brand'}${detail}`, 'error');
    }
  };

  return (
    <>
        <Field
          label="Product name"
          required
          error={need.has('name') ? REQ : null}
          value={d.name}
          onChangeText={(v) => d.setBasics({ name: v })}
          placeholder="e.g. Oversized Cotton Tee"
        />
        <AiCopyHint field="name" />

        <View style={styles.block}>
          <Select
            label="Brand"
            placeholder="Choose a brand"
            loading={brandsQ.isLoading}
            options={brandOptions}
            selected={d.brandId ? [d.brandId] : []}
            onChange={(v) => d.setBasics({ brandId: v[0] ?? null })}
          />
          <PressableScale
            onPress={() => {
              easeLayout();
              setBrandOpen((o) => !o);
            }}
            haptic={false}
            style={styles.inlineAction}
          >
            <Icon name={brandOpen ? 'close' : 'add'} size={16} color={colors.ink} />
            <AppText variant="meta" color={colors.ink}>
              {brandOpen ? 'Cancel new brand' : 'Create new brand'}
            </AppText>
          </PressableScale>
          {brandOpen ? (
            <View style={styles.brandCreate}>
              <Field
                label="New brand name"
                value={newBrand}
                onChangeText={setNewBrand}
                placeholder="e.g. Trendzo Originals"
              />
              <PrimaryButton
                label="Create & select"
                tone="accent"
                loading={createBrand.isPending}
                onPress={onCreateBrand}
              />
            </View>
          ) : null}
        </View>

        <Select
          label="Category"
          required
          error={need.has('category') ? REQ : null}
          placeholder="Choose a category"
          loading={categoriesQ.isLoading}
          options={categoryOptions}
          selected={d.categoryId ? [d.categoryId] : []}
          onChange={(v) => d.setBasics({ categoryId: v[0] ?? null })}
        />

        <View style={styles.block}>
          <AppText variant="sectionLabel" color={need.has('gender') ? colors.danger : colors.meta}>
            {need.has('gender') ? 'Gender * - required to publish' : 'Gender *'}
          </AppText>
          <View style={styles.pillRow}>
            {GENDER_PILLS.map((p) => {
              const on =
                p.value === 'unisex'
                  ? d.genders.length >= 2
                  : d.genders.length === 1 && d.genders[0] === p.value;
              return (
                <PressableScale
                  key={p.value}
                  onPress={() =>
                    d.setGenders(p.value === 'unisex' ? ['her', 'him'] : [p.value])
                  }
                  toScale={0.97}
                  style={[styles.pill, on ? styles.pillOn : null]}
                >
                  {on ? <Icon name="checkmark" size={15} color={colors.accentInk} /> : null}
                  <AppText variant="bodyMedium" color={on ? colors.accentInk : colors.ink}>
                    {p.label}
                  </AppText>
                </PressableScale>
              );
            })}
          </View>
        </View>

        {/* Product pricing - variants can override the selling price per colour. */}
        <View style={styles.priceRow}>
          <Field
            containerStyle={styles.flexField}
            label="MRP"
            prefix="₹"
            keyboardType="decimal-pad"
            value={d.baseMrp}
            onChangeText={(v) => d.setBasics({ baseMrp: v })}
            placeholder="Higher"
          />
          <Field
            containerStyle={styles.flexField}
            label="Selling price"
            required
            error={need.has('price') ? REQ : null}
            prefix="₹"
            keyboardType="decimal-pad"
            value={d.basePrice}
            onChangeText={(v) => d.setBasics({ basePrice: v })}
            placeholder="499"
          />
        </View>


      {showStock && d.variantMode === 'single' ? (
        <Field
          label="Stock"
          keyboardType="number-pad"
          value={d.single.stock}
          onChangeText={(v) => d.setSingle({ stock: v })}
          placeholder="0"
        />
      ) : null}
    </>
  );
}

/** Gallery: add photos, create AI photos, drag to reorder, remove. */
export function GalleryField({ onDragging }: { onDragging?: (dragging: boolean) => void }) {
  const navigation = useNavigation<any>();
  const toast = useToast();
  const d = useProductDraft();
  const need = useNeeded();
  const [uploading, setUploading] = useState(false);
  const setDragging = (v: boolean) => onDragging?.(v);

  const addImages = async () => {
    if (d.gallery.length >= MAX_IMAGES) {
      toast.show(`Up to ${MAX_IMAGES} images`, 'info');
      return;
    }
    setUploading(true);
    try {
      const urls = await pickAndUploadImages(0);
      if (urls.length) d.addGalleryUrls(urls.slice(0, MAX_IMAGES - d.gallery.length));
    } catch (e: any) {
      toast.show(e?.message ?? 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  // Detour into the AI mockup generator; keep the draft so nothing is re-typed.
  const generateMockup = () => {
    d.setPendingMockup(true);
    useCaptureDraft.getState().clear();
    navigation.navigate('SelectPhotos');
  };

  return (
    <>
        {/* Gallery */}
        <View style={styles.block}>
          <AppText variant="sectionLabel" color={need.has('images') ? colors.danger : colors.meta}>
            {need.has('images') ? 'Gallery images - add at least one to publish' : 'Gallery images'}
          </AppText>
          {d.gallery.length ? (
            <>
              <AppText variant="meta" color={colors.meta}>
                Hold &amp; drag to reorder · the first image is the primary.
              </AppText>
              <SortableGallery
                urls={d.gallery}
                onReorder={d.setGallery}
                onRemove={d.removeGalleryUrl}
                onDragStart={() => setDragging(true)}
                onDragEnd={() => setDragging(false)}
              />
            </>
          ) : (
            <AppText variant="meta" color={colors.meta}>
              Add images or create AI photos to build the gallery.
            </AppText>
          )}
          <View style={styles.galleryActions}>
            <PressableScale onPress={addImages} style={styles.addBtn} disabled={uploading}>
              {uploading ? (
                <ActivityIndicator color={colors.ink} />
              ) : (
                <>
                  <Icon name="images-outline" size={18} color={colors.ink} />
                  <AppText variant="bodyMedium" color={colors.ink}>
                    Add images
                  </AppText>
                </>
              )}
            </PressableScale>
            <PressableScale onPress={generateMockup} style={styles.mockupBtn}>
              <Icon name="image-outline" size={18} color={colors.accentInk} />
              <AppText variant="bodyMedium" color={colors.accentInk}>
                Create AI photos
              </AppText>
            </PressableScale>
          </View>
        </View>
    </>
  );
}

/** Descriptions, return policy, occasion, age groups, HSN. */
export function DetailsFields() {
  const d = useProductDraft();
  const need = useNeeded();
  return (
    <>
        {/* Both descriptions are required to PUBLISH (assertListingPublishable),
            though a draft saves without them — hence required markers here rather
            than a hard block on leaving the step. */}
        <Field
          label="Description"
          required
          error={need.has('description') ? 'Required to publish' : null}
          value={d.description}
          onChangeText={(v) => d.setDetails({ description: v })}
          placeholder="Short product description"
          multiline
        />
        <AiCopyHint field="description" />
        <Field
          label="Full description"
          required
          error={need.has('descriptionLong') ? 'Required to publish' : null}
          value={d.descriptionLong}
          onChangeText={(v) => d.setDetails({ descriptionLong: v })}
          placeholder="Longer details, fabric, care…"
          multiline
          editable={d.descriptionLongEditable}
        />
        {d.descriptionLongEditable ? (
          <AiCopyHint field="descriptionLong" />
        ) : (
          // Rich formatting (bold, headings, links, tables...) from the web editor
          // can't round-trip through a plain text box without being lost.
          <AppText variant="meta" color={colors.meta} style={styles.caption}>
            Formatted on the web portal - edit it there to keep the formatting.
          </AppText>
        )}
        <Select
          label="Return policy"
          options={POLICIES}
          selected={[d.listingPolicy]}
          onChange={(v) => d.setDetails({ listingPolicy: (v[0] as ListingPolicy) ?? 'return' })}
        />
        <Select
          label="Occasion"
          multiple
          placeholder="Select occasions"
          options={OCCASIONS.map((o) => ({ value: o, label: o }))}
          selected={d.occasion}
          onChange={(v) => d.setDetails({ occasion: v })}
        />
        <Select
          label="Age groups"
          multiple
          placeholder="Select age groups"
          options={AGE_GROUP_VALUES.map((a) => ({ value: a, label: a }))}
          selected={d.ageGroups}
          onChange={(v) => d.setDetails({ ageGroups: v })}
        />
        <Field
          label="HSN code"
          value={d.hsn}
          onChangeText={(v) => d.setDetails({ hsn: v })}
          placeholder="e.g. 6109"
          keyboardType="number-pad"
        />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: spacing.md, paddingBottom: spacing.lg, gap: spacing.lg },
  priceRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flexField: { flex: 1 },
  caption: { marginTop: -spacing.xs, marginLeft: 2 },
  block: { gap: spacing.sm },
  inlineAction: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: 2 },
  brandCreate: {
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  pillRow: { flexDirection: 'row', gap: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  pillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  galleryActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  addBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    height: 48,
    borderRadius: radii.sm + 4,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    borderStyle: 'dashed',
    backgroundColor: colors.surface,
  },
  mockupBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    height: 48,
    borderRadius: radii.sm + 4,
    backgroundColor: colors.accent,
  },
  footer: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    backgroundColor: colors.canvas,
  },
});
