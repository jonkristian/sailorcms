import {
  listCollectionItems,
  listRelatedItems,
  type ItemListEntry
} from 'sailorcms/remote/collections.remote';

/**
 * A collection's items for the editor: the most recently updated, or those related to an
 * item. Shared by the items panel and the J/K shortcuts, so both walk the same list, search
 * included. It stays put while you move between items, so the order doesn't shift under
 * you as you save, and the related list stays that of the item it was opened from.
 */
export const itemList = $state<{
  slug: string | null;
  search: string;
  items: ItemListEntry[];
  loading: boolean;
  /** The item the related list is for, while showing related items. */
  relatedTo: string | null;
}>({ slug: null, search: '', items: [], loading: false, relatedTo: null });

let token = 0;

export async function loadItems(slug: string, search = '') {
  const mine = ++token;
  if (itemList.slug !== slug) {
    itemList.items = [];
    itemList.relatedTo = null;
  }
  itemList.slug = slug;
  itemList.search = search;
  itemList.loading = true;
  try {
    const result = await listCollectionItems({ collectionSlug: slug, search });
    if (mine === token) itemList.items = result.items;
  } finally {
    if (mine === token) itemList.loading = false;
  }
}

/** The items related to the one the related list is for; cached per item. */
export function relatedItems(slug: string) {
  return itemList.relatedTo
    ? listRelatedItems({ collectionSlug: slug, itemId: itemList.relatedTo })
    : null;
}

/** The item before (-1) or after (1) `currentId` in the list, loading it first if needed. */
export async function neighbourItem(slug: string, currentId: string, dir: -1 | 1) {
  let ids: string[];
  if (itemList.relatedTo && itemList.slug === slug) {
    // From the item the list is for, on through its related items
    const { items } = await listRelatedItems({ collectionSlug: slug, itemId: itemList.relatedTo });
    ids = [itemList.relatedTo, ...items.map((item) => item.id)];
  } else {
    if (itemList.slug !== slug) await loadItems(slug);
    ids = itemList.items.map((item) => item.id);
  }
  const index = ids.indexOf(currentId);
  return index < 0 ? null : (ids[index + dir] ?? null);
}
