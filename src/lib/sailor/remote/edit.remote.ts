// On-page editing: turning edit mode on and off, and saving one field from the page.

import { command, query, getRequestEvent } from '$app/server';
import { can } from 'sailorcms/core/security.server';
import { saveEntity } from 'sailorcms/core/content/save.server';
import { fieldsOf } from 'sailorcms/core/content/definitions';
import { recordItemRevision } from 'sailorcms/core/edit/revision.server';
import { rowEdit, rowFields } from 'sailorcms/core/edit/edit-rows.server';
import {
  EDIT_COOKIE,
  choiceInput,
  isChoiceType,
  isImageField,
  isInlineType,
  parseEditKey,
  parseFieldKey
} from 'sailorcms/core/edit/edit-ref';

/** Whether the signed-in user may edit on the page, so the widget offers it. */
export const getEditAccess = query(async () => {
  const { locals } = getRequestEvent();
  return { canEdit: !!locals.user?.id && (await can('update', 'content')) };
});

/** Turn edit mode on or off for this browser. Only users who may update content can turn it on. */
export const setEditMode = command('unchecked', async ({ on }: { on: boolean }) => {
  const { locals, cookies } = getRequestEvent();
  if (!on) {
    cookies.delete(EDIT_COOKIE, { path: '/' });
    return { success: true as const };
  }
  if (!locals.user?.id) return { success: false as const, error: 'Unauthorized' };
  if (!(await can('update', 'content'))) return { success: false as const, error: 'Forbidden' };
  // Readable by the page so the widget knows to load the editor
  cookies.set(EDIT_COOKIE, '1', { path: '/', httpOnly: false, sameSite: 'lax' });
  return { success: true as const };
});

/**
 * Save one field of an item, global, block or one of their array rows from the
 * page: text or rich text as a string, a choice as `true`/`false`, a date or
 * an option's value (empty clears it), an image field as file ids. It goes
 * live straight away.
 */
export const saveEditField = command(
  'unchecked',
  async ({
    key,
    field,
    value,
    owner
  }: {
    key: string;
    field: string;
    value: string | string[];
    /** For a block: its item's key, whose revision records the change. */
    owner?: string;
  }) => {
    const { locals } = getRequestEvent();
    if (!locals.user?.id) return { success: false as const, error: 'Unauthorized' };
    if (!(await can('update', 'content'))) return { success: false as const, error: 'Forbidden' };

    const parsed = parseFieldKey(key);
    if (!parsed) return { success: false as const, error: 'Unknown item' };
    const { target, path } = parsed;
    const config =
      (path.length
        ? rowFields(target, path)?.[field]
        : fieldsOf(target.kind, target.slug)[field]) ?? {};

    let stored: unknown = value;
    if (isImageField(config)) {
      if (!Array.isArray(value) || !value.every((id) => typeof id === 'string')) {
        return { success: false as const, error: 'Invalid value' };
      }
      if (value.length > 1 && !config.items?.multiple) {
        return { success: false as const, error: 'This field takes one image' };
      }
    } else if (isChoiceType(config.type) && !config.core) {
      stored = choiceInput(config.type, config, value);
      if (stored === undefined) return { success: false as const, error: 'Invalid value' };
    } else if (!isInlineType(config?.type) || typeof value !== 'string') {
      return { success: false as const, error: 'This field cannot be edited on the page' };
    }

    let data: Record<string, unknown> = { [field]: stored };
    let locale = target.locale;
    if (path.length) {
      const row = await rowEdit(target, path, field, stored);
      if (!row) return { success: false as const, error: 'Unknown item' };
      ({ data, locale } = row);
    }

    const result = await saveEntity({
      kind: target.kind,
      slug: target.slug,
      id: target.id,
      data,
      locale,
      user: locals.user,
      allow: { create: false, update: true },
      // One field is not a revision; the whole item is recorded below
      revision: false
    });
    if (!result.success) return result;

    if (target.kind === 'block') {
      const item = owner ? parseEditKey(owner) : null;
      if (item) await recordItemRevision(item, locals.user, target.id);
    } else {
      await recordItemRevision(target, locals.user);
    }
    return result;
  }
);
