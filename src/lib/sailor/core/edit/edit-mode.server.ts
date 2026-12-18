// On-page editing, server side: whether the current request is an editor's in
// edit mode, and the `_edit` refs the site loaders attach to what they return.

import { isAdminPath } from '../utils/admin-path';
import { getRequestEvent } from '$app/server';
import type { RequestEvent } from '@sveltejs/kit';
import { definitionOf, fieldsOf } from '../content/definitions';
import { fieldLabel } from '../content/display';
import { SEO_FIELDS } from '../types';
import type { FieldConfig } from '../content/storage';
import {
  EDIT_COOKIE,
  editKey,
  fileIds,
  isImageField,
  isChoiceType,
  isInlineType,
  rowKey,
  choiceOptions,
  storedChoice,
  storedText,
  type EditRef,
  type EditTarget
} from './edit-ref';

const decided = new WeakMap<object, Promise<boolean>>();

/**
 * The site page a request is for. A remote call is made from a page: commands
 * and forms send its path, queries don't, so for those the same-origin
 * `Referer` says which page asked. Null when that can't be told. Read from the
 * request, as a query may not read `event.url`, not even while a page renders.
 */
function pagePath(event: RequestEvent): string | null {
  const requested = new URL(event.request.url);
  if (!event.isRemoteRequest) return requested.pathname;
  const sent = event.request.headers.get('x-sveltekit-pathname');
  if (sent) return sent;
  const referer = event.request.headers.get('referer');
  if (!referer) return null;
  try {
    const from = new URL(referer);
    // Behind a proxy the server may see another origin than the browser does
    const sameOrigin =
      event.request.headers.get('sec-fetch-site') === 'same-origin' ||
      from.origin === requested.origin;
    return sameOrigin ? from.pathname : null;
  } catch {
    return null;
  }
}

/**
 * True for a request from a site page, a remote call from one included, by a
 * signed-in user who may update content and has edit mode on. False outside a
 * request (CLI, scripts) and for the admin, so only the site's content carries
 * refs.
 */
export function inEditMode(): Promise<boolean> {
  let event: RequestEvent;
  try {
    event = getRequestEvent();
  } catch {
    return Promise.resolve(false);
  }
  const { locals, cookies } = event;
  if (!locals.user || cookies.get(EDIT_COOKIE) !== '1') return Promise.resolve(false);
  let pathname: string | null;
  try {
    pathname = pagePath(event);
  } catch {
    return Promise.resolve(false);
  }
  if (!pathname || isAdminPath(pathname)) return Promise.resolve(false);

  let answer = decided.get(locals);
  if (!answer) {
    answer = Promise.resolve(locals.security.hasPermission('update', 'content')).catch(() => false);
    decided.set(locals, answer);
  }
  return answer;
}

function adminUrl(target: EditTarget): string | undefined {
  const query = target.locale ? `?locale=${encodeURIComponent(target.locale)}` : '';
  if (target.kind === 'collection')
    return `/sailor/collections/${target.slug}/${target.id}${query}`;
  if (target.kind === 'global') {
    const flat = definitionOf('global', target.slug)?.dataType === 'flat';
    return flat
      ? `/sailor/globals/${target.slug}${query}`
      : `/sailor/globals/${target.slug}/${target.id}${query}`;
  }
  return undefined;
}

/** A template's display name: a string, or `{ singular, plural }` for collections and globals. */
function templateName(name: unknown): string | undefined {
  if (typeof name === 'string') return name;
  if (name && typeof name === 'object' && 'singular' in name) return String(name.singular);
  return undefined;
}

/** The fields of `defs` that can be edited on the page, with their values. */
function editFields(
  defs: Record<string, FieldConfig>,
  values: Record<string, unknown>,
  offerable: (name: string, field: FieldConfig) => boolean
): EditRef['fields'] {
  const fields: EditRef['fields'] = {};
  for (const [name, field] of Object.entries(defs)) {
    if (field?.hidden || field?.readonly) continue;
    const add = offerable(name, field) && field.offer !== false;
    if (isInlineType(field?.type)) {
      const marks = field.type === 'string' || field.type === 'text' ? field.marks : undefined;
      fields[name] = {
        type: field.type,
        label: fieldLabel(name, field),
        value: storedText(values[name]),
        ...(marks?.length && { marks }),
        ...(add && { add })
      };
    } else if (isChoiceType(field?.type) && !field.core) {
      // Core choices (status) have their own rules; they stay in the admin
      const options = field.type === 'select' ? choiceOptions(field.options) : undefined;
      fields[name] = {
        type: field.type,
        label: fieldLabel(name, field),
        value: storedChoice(field.type, values[name]),
        ...(options && { options }),
        ...(add && { add })
      };
    } else if (isImageField(field)) {
      fields[name] = {
        type: 'file',
        label: fieldLabel(name, field),
        multiple: !!field.items?.multiple,
        value: fileIds(values[name]),
        ...(add && { add })
      };
    }
  }
  return fields;
}

export function editRef(
  target: EditTarget,
  values: Record<string, unknown>,
  owner?: EditRef
): EditRef {
  const definition = definitionOf(target.kind, target.slug);
  return {
    key: editKey(target),
    label: templateName(definition?.name) ?? target.slug,
    admin: owner?.admin ?? adminUrl(target),
    ...(owner && { owner: owner.key }),
    fields: editFields(
      fieldsOf(target.kind, target.slug),
      values,
      (name, field) => !field.core && !(name in SEO_FIELDS)
    )
  };
}

/**
 * Put `_edit` on the rows of `parent`'s arrays, and theirs in turn. A row
 * opens its item in the admin and records the item's revision, as its block
 * does.
 */
function attachRowRefs(
  parent: EditRef,
  defs: Record<string, FieldConfig>,
  values: Record<string, unknown>
): void {
  for (const [name, field] of Object.entries(defs)) {
    if (field?.type !== 'array' || field.hidden || !Array.isArray(values[name])) continue;
    const props: Record<string, FieldConfig> = field.items?.properties ?? {};
    for (const row of values[name] as Record<string, unknown>[]) {
      if (!row || typeof row.id !== 'string') continue;
      const ref: EditRef = {
        key: rowKey(parent.key, name, row.id),
        label: typeof field.items?.label === 'string' ? field.items.label : fieldLabel(name, field),
        admin: parent.admin,
        ...(parent.owner && { owner: parent.owner }),
        fields: editFields(props, row, () => true)
      };
      row._edit = ref;
      attachRowRefs(ref, props, row);
    }
  }
}

/**
 * Put `_edit` on a collection or global item, on its blocks and on the rows of
 * their arrays. Blocks and rows open their item in the admin. A no-op unless
 * the request is in edit mode.
 */
export async function attachEditRefs(
  kind: 'collection' | 'global',
  slug: string,
  item: Record<string, unknown> | null | undefined
): Promise<void> {
  if (!item || !(await inEditMode())) return;
  const ref = editRef(
    {
      kind,
      slug,
      id: String(item.id),
      locale: typeof item.locale === 'string' ? item.locale : null
    },
    item
  );
  item._edit = ref;
  attachRowRefs(ref, fieldsOf(kind, slug), item);

  const visit = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes as Record<string, unknown>[]) {
      if (!node) continue;
      if (node._type === 'group') visit(node.blocks);
      else if (typeof node.blockType === 'string' && node.id) {
        const blockRef = editRef(
          { kind: 'block', slug: node.blockType, id: String(node.id), locale: null },
          node,
          ref
        );
        node._edit = blockRef;
        attachRowRefs(blockRef, fieldsOf('block', node.blockType), node);
      }
    }
  };
  visit(item.blocks);
}
