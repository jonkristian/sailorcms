// Admin edit page for a single repeatable-global item.
//
// Thin wrapper around `loadGlobalItem`; saves go through the `saveGlobal`
// remote function.

import { error, redirect, isHttpError, isRedirect } from '@sveltejs/kit';
import { loadGlobalItem } from 'sailorcms/core/data/loaders/global-item.server';

export const load = async ({ params, locals, url }: any) => {
  if (!locals.user?.id) {
    throw redirect(303, '/sailor/auth/login');
  }

  const { slug, id } = params;

  let loaded;
  try {
    loaded = await loadGlobalItem({
      slug,
      itemId: id,
      user: { id: locals.user.id },
      locale: url.searchParams.get('locale') ?? undefined
    });
  } catch (err) {
    // A `redirect()` or `error()` thrown deeper is a deliberate response, not a
    // failure — rethrow it untouched. Flattening everything into a 500 here
    // turned auth redirects and 404s into server errors.
    if (isHttpError(err) || isRedirect(err)) throw err;
    if (err && (err as any).notFound) {
      throw error(404, (err as Error).message);
    }
    throw error(500, err instanceof Error ? err.message : 'Failed to load global item');
  }

  // /new sentinel: loader generated a fresh UUID for repeatable items —
  // swap the URL so refresh / share / save all target the same row.
  if (id === 'new' && loaded.isNewItem && loaded.item?.id && loaded.item.id !== 'new') {
    const target = new URL(url);
    target.pathname = target.pathname.replace(/\/new$/, `/${loaded.item.id}`);
    throw redirect(307, target.pathname + target.search);
  }

  return {
    page: loaded.item,
    item: loaded.item,
    isNewItem: loaded.isNewItem,
    global: loaded.global,
    slug,
    localized: loaded.localized,
    availableLocales: loaded.availableLocales,
    currentLocale: loaded.currentLocale,
    translatedLocales: loaded.translatedLocales
  };
};
