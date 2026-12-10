// On-page editing: the ref Sailor attaches to items and blocks for editors in
// edit mode, and the key that names an entity in the page's markup. Client-safe.

export type EditKind = 'collection' | 'global' | 'block';

/** Field types that can be edited in place on the page. */
export const INLINE_TYPES = ['string', 'text', 'textarea', 'wysiwyg'] as const;
export type InlineType = (typeof INLINE_TYPES)[number];
/** Field types set from a short list or a calendar by the field, not typed. */
export const CHOICE_TYPES = ['select', 'boolean', 'date'] as const;
export type ChoiceType = (typeof CHOICE_TYPES)[number];
/** Inline text types, choices, and image fields picked from the media library. */
export type EditType = InlineType | ChoiceType | 'file';

export interface EditOption {
  label: string;
  value: string;
}

/** The cookie that turns edit mode on for a signed-in editor. */
export const EDIT_COOKIE = 'sailor_edit';

/** What `getCollections` / `getGlobals` put on `_edit` for editors in edit mode. */
export interface EditRef {
  /** `kind:slug:id`, with `:locale` for a translation; a row of an array adds `/field/id`. */
  key: string;
  /** The template's name, shown on the block badge. */
  label: string;
  /** Where the item opens in the admin. */
  admin?: string;
  /** A block's item, whose revision records the block's changes. */
  owner?: string;
  /** Inline-editable fields. */
  fields: Record<string, EditField>;
}

export interface EditField {
  type: EditType;
  label: string;
  /** Image fields: whether it takes several files. */
  multiple?: boolean;
  /** One-line text fields: the formatting allowed in them. */
  marks?: string[];
  /** Select fields: what can be picked. */
  options?: EditOption[];
  /** Offered on the block badge when the page doesn't show it: a template field, not a core or SEO one. */
  add?: boolean;
  /**
   * What is stored, as editing starts from it: text, or an image field's file
   * ids. Kept on the ref so it still holds when the site maps the item into
   * its own shape and renames or reworks its fields.
   */
  value: string | string[];
}

export interface EditTarget {
  kind: EditKind;
  slug: string;
  id: string;
  locale: string | null;
}

export function editKey({ kind, slug, id, locale }: EditTarget): string {
  return [kind, slug, id, ...(locale ? [locale] : [])].join(':');
}

export function parseEditKey(key: string): EditTarget | null {
  if (key.includes('/')) return null;
  const [kind, slug, id, locale] = key.split(':');
  if (kind !== 'collection' && kind !== 'global' && kind !== 'block') return null;
  if (!slug || !id) return null;
  return { kind, slug, id, locale: locale || null };
}

/** One step down into an array: the field and the row's id. */
export interface RowStep {
  field: string;
  id: string;
}

/** The key of a row in `parent`'s array `field`: `parent/field/id`, nested rows adding a step each. */
export function rowKey(parent: string, field: string, id: string): string {
  return `${parent}/${field}/${id}`;
}

/** An edit key's item, global or block, and for a row the way down to it. */
export function parseFieldKey(key: string): { target: EditTarget; path: RowStep[] } | null {
  const [head, ...rest] = key.split('/');
  const target = parseEditKey(head);
  if (!target || rest.length % 2) return null;
  const path: RowStep[] = [];
  for (let i = 0; i < rest.length; i += 2) {
    if (!rest[i] || !rest[i + 1]) return null;
    path.push({ field: rest[i], id: rest[i + 1] });
  }
  return { target, path };
}

/** A text field's value as stored, for editing to start from. */
export function storedText(value: unknown): string {
  if (value == null) return '';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** A file field's value as ids, whether it came as ids or file objects, one or several. */
export function fileIds(value: unknown): string[] {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list
    .map((file) => (typeof file === 'string' ? file : (file as { id?: string })?.id))
    .filter((id): id is string => !!id);
}

export function isInlineType(type: unknown): type is InlineType {
  return INLINE_TYPES.includes(type as InlineType);
}

export function isChoiceType(type: unknown): type is ChoiceType {
  return CHOICE_TYPES.includes(type as ChoiceType);
}

/** A select field's options, each as `{ label, value }`. */
export function choiceOptions(options: unknown): EditOption[] {
  if (!Array.isArray(options)) return [];
  return options
    .map((option) =>
      typeof option === 'string'
        ? { label: option, value: option }
        : option && typeof option === 'object' && 'value' in option
          ? { label: String(option.label ?? option.value), value: String(option.value) }
          : null
    )
    .filter((option): option is EditOption => !!option);
}

/** A choice field's value as the page edits it: `true`/`false`, `YYYY-MM-DD`, or the option's value. */
export function storedChoice(type: ChoiceType, value: unknown): string {
  if (type === 'boolean')
    return String(value === true || value === 1 || value === 'true' || value === '1');
  if (value == null || value === '') return '';
  if (type === 'date') {
    const date = value instanceof Date ? value : null;
    if (date) return isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
    return String(value).slice(0, 10);
  }
  return String(value);
}

/**
 * A value sent from the page for a choice field, as it is stored; undefined
 * when it isn't one the field takes. An empty select or date is cleared.
 */
export function choiceInput(
  type: ChoiceType,
  field: { options?: unknown },
  value: unknown
): string | boolean | null | undefined {
  if (typeof value !== 'string') return undefined;
  if (type === 'boolean') return value === 'true' ? true : value === 'false' ? false : undefined;
  if (value === '') return null;
  if (type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
  return choiceOptions(field.options).some((option) => option.value === value) ? value : undefined;
}

/** Image fields can be changed on the page; other file fields stay in the admin. */
export function isImageField(field: {
  type?: unknown;
  items?: { fileType?: string; accept?: string };
}): boolean {
  if (field?.type !== 'file') return false;
  return field.items?.fileType === 'image' || !!field.items?.accept?.startsWith('image/');
}
