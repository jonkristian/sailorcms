// On-page editing for the site's templates. Spread `edit()` onto the element
// that shows a block, an item, a row of one of their arrays, or one of its
// fields:
//
//   <section {...edit(block)}>
//     <h2 {...edit(block, 'title')}>{block.title}</h2>
//     <div class="prose" {...edit(block, 'content')}>{@html block.content}</div>
//     <img {...edit(block, 'image')} src={…} alt="" />
//     <ul {...edit(block, 'images')}>
//       {#each block.images as image (image.id)}
//         <li {...edit(block, 'images', { item: image })}>…</li>
//       {/each}
//     </ul>
//   </section>
//
// For visitors it adds nothing. For a signed-in editor in edit mode the block
// gets an outline and a badge, text and rich text fields can be edited right
// on the page, and image fields open a picker. Changes go live when saved.
//
// What `edit()` needs is the `_edit` ref Sailor puts on items and blocks; the
// values to edit come from the ref, not from the object. So a site that maps
// content into its own shape keeps editing by carrying the ref along, with
// `withEdit(viewModel, raw)`, and field names stay the template's.

import { fileIds, type EditField, type EditRef } from 'sailorcms/core/edit/edit-ref';

export type EditAttributes = Record<`data-sailor-${string}`, string>;

/**
 * Anything `edit()` takes: an item or block from Sailor, or a view-model given
 * its ref by `withEdit`. Any object, so the generated types fit as they are;
 * one without a ref just marks nothing.
 */
export type EditSource = object | null | undefined;

type WithRef = { _edit?: EditRef };

/** For a block or an item as a whole. */
export interface EditOptions {
  /**
   * The fields the badge offers when the page doesn't show them: by default
   * all of them; a list for only those, or `false` for none. Useful when one
   * global feeds several parts of a page.
   */
  offer?: string[] | false;
}

/** For one field. */
export interface EditFieldOptions {
  /** One image of a field that takes several: a click replaces just that image, and it can be dragged to another place. */
  item?: unknown;
  /** What the page shows while the field is empty, a fallback from code: editing an empty field shows it greyed out. */
  placeholder?: string;
}

/** `viewModel`, carrying the edit ref of the item or block it was made from. */
export function withEdit<T extends object>(viewModel: T, source: unknown): T & WithRef {
  const ref = (source as WithRef | null | undefined)?._edit;
  return ref ? { ...viewModel, _edit: ref } : viewModel;
}

function isEmpty(value: EditField['value']): boolean {
  if (Array.isArray(value)) return value.length === 0;
  return value.replace(/<p>\s*<\/p>/g, '').trim() === '';
}

function encode(value: EditField['value']): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export function edit(source: unknown, options?: EditOptions): EditAttributes;
export function edit(source: unknown, field: string, options?: EditFieldOptions): EditAttributes;
export function edit(
  source: unknown,
  fieldOrOptions?: string | EditOptions,
  fieldOptions: EditFieldOptions = {}
): EditAttributes {
  const ref = (source as WithRef | null | undefined)?._edit;
  if (!ref) return {};

  if (typeof fieldOrOptions !== 'string') {
    // A field the page doesn't show has nothing to click, so the block's badge
    // offers it; the runtime leaves out the ones it finds on the page
    const only = fieldOrOptions?.offer;
    const offered =
      only === false
        ? []
        : Object.entries(ref.fields)
            .filter(([name, f]) => f.add && (!only || only.includes(name)))
            .map(([name, f]) => ({
              field: name,
              type: f.type,
              label: f.label,
              multiple: f.multiple,
              marks: f.marks,
              options: f.options,
              ...(!isEmpty(f.value) && { value: encode(f.value) })
            }));
    return {
      'data-sailor-edit': ref.key,
      'data-sailor-label': ref.label,
      ...(ref.admin ? { 'data-sailor-admin': ref.admin } : {}),
      ...(ref.owner ? { 'data-sailor-owner': ref.owner } : {}),
      ...(offered.length ? { 'data-sailor-offered': JSON.stringify(offered) } : {})
    };
  }

  const field = fieldOrOptions;
  const config = ref.fields[field];
  if (!config) return {};
  const { item, placeholder } = fieldOptions;
  const ids = Array.isArray(config.value) ? config.value : [];
  const itemId = item === undefined ? null : (fileIds(item)[0] ?? null);
  const index = itemId ? ids.indexOf(itemId) : -1;
  return {
    'data-sailor-edit': ref.key,
    'data-sailor-field': field,
    'data-sailor-type': config.type,
    'data-sailor-name': config.label,
    'data-sailor-value': encode(config.value),
    ...(itemId && index >= 0
      ? { 'data-sailor-item': itemId, 'data-sailor-index': String(index) }
      : {}),
    ...(placeholder ? { 'data-sailor-placeholder': placeholder } : {}),
    ...(config.marks ? { 'data-sailor-marks': config.marks.join(',') } : {}),
    ...(config.options ? { 'data-sailor-options': JSON.stringify(config.options) } : {}),
    ...(config.multiple ? { 'data-sailor-multiple': 'true' } : {}),
    ...(ref.owner ? { 'data-sailor-owner': ref.owner } : {})
  };
}
