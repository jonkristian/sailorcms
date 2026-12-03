import { refreshAll } from '$app/navigation';
import { m } from '$sailor/i18n';
import { toast } from 'sailorcms/core/ui/toast';
import { pluralize } from 'sailorcms/utils/ui/text';
import { deleteGlobalItems } from '../data.remote.js';

/**
 * Delete a global's items (they go to Recovery), say how it went, and reload
 * the page's data. Every global view deletes through this. True when deleted.
 */
export async function deleteItems(globalSlug: string, ids: string[]): Promise<boolean> {
  if (!ids.length) return true;
  try {
    const result = await deleteGlobalItems({ globalSlug, itemIds: ids });
    if (!result.success) {
      toast.error(result.error || m.toast_delete_item_failed());
      return false;
    }
    toast.success(
      ids.length === 1
        ? m.toast_item_deleted()
        : m.toast_items_deleted_count({
            count: ids.length,
            items: pluralize(ids.length, m.common_item_singular(), m.common_item_plural())
          })
    );
    await refreshAll();
    return true;
  } catch {
    toast.error(m.toast_delete_item_failed());
    return false;
  }
}
