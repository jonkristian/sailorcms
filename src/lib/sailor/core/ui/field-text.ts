// Labels, descriptions and placeholders for the fields Sailor adds itself
// (title, slug, status, the SEO fields…), in the admin's language. Their
// English defaults are baked into the generated definitions, so a field still
// carrying the default gets the translation; one a template relabelled
// ("Section Title") keeps the template's words.

import { m } from '$sailor/i18n';
import { BLOCK_CORE_FIELDS, CORE_FIELDS, SEO_FIELDS } from '../types';
import { fieldLabel } from '../content/display';

type Part = 'label' | 'description' | 'placeholder';
type Field = { label?: string; title?: string; description?: string; placeholder?: string };

const TEXTS: Record<string, Partial<Record<Part, () => string>>> = {
  title: { label: m.field_core_title },
  slug: { label: m.field_core_slug },
  status: { label: m.field_core_status },
  author: { label: m.field_core_author },
  sort: { label: m.field_core_sort },
  parent_id: { label: m.field_core_parent },
  last_modified_by: { label: m.field_core_last_modified_by },
  anchor: { label: m.field_core_anchor, description: m.field_core_anchor_description },
  audiences: { label: m.field_core_audiences, description: m.field_core_audiences_description },
  meta_title: {
    label: m.field_seo_meta_title,
    description: m.field_seo_meta_title_description,
    placeholder: m.field_seo_meta_title_placeholder
  },
  meta_description: {
    label: m.field_seo_meta_description,
    description: m.field_seo_meta_description_description,
    placeholder: m.field_seo_meta_description_placeholder
  },
  og_title: {
    label: m.field_seo_og_title,
    description: m.field_seo_og_title_description,
    placeholder: m.field_seo_og_title_placeholder
  },
  og_description: {
    label: m.field_seo_og_description,
    description: m.field_seo_og_description_description,
    placeholder: m.field_seo_og_description_placeholder
  },
  og_image: { label: m.field_seo_og_image, description: m.field_seo_og_image_description },
  canonical_url: {
    label: m.field_seo_canonical_url,
    description: m.field_seo_canonical_url_description
  },
  noindex: { label: m.field_seo_noindex, description: m.field_seo_noindex_description }
};

/** The English each Sailor field ships with, from either of its definitions. */
function defaults(key: string): Field[] {
  return [CORE_FIELDS, BLOCK_CORE_FIELDS, SEO_FIELDS]
    .map((set) => (set as Record<string, Field>)[key])
    .filter(Boolean);
}

function translated(key: string, field: Field | undefined, part: Part): string | undefined {
  const text = TEXTS[key]?.[part];
  if (!text || !field) return undefined;
  const value = part === 'label' ? field.label || field.title : field[part];
  const isDefault = defaults(key).some(
    (d) => (part === 'label' ? d.label || d.title : d[part]) === value
  );
  return isDefault ? text() : undefined;
}

/** A field's label for the admin, translated when it's one of Sailor's own. */
export function adminFieldLabel(key: string, field: Field | undefined): string {
  return translated(key, field, 'label') ?? fieldLabel(key, field);
}

/** A field's description or placeholder, translated when it's one of Sailor's own. */
export function adminFieldText(
  key: string,
  field: Field | undefined,
  part: 'description' | 'placeholder'
): string | undefined {
  return translated(key, field, part) ?? field?.[part];
}
