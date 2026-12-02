<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import DeleteDialog from 'sailorcms/components/sailor/dialogs/DeleteDialog.svelte';
  import { toast } from 'sailorcms/core/ui/toast';
  import { restoreCollectionItem } from '../../../collections/data.remote.js';
  import { purgeCollectionItem } from '../../data.remote.js';
  import RecoverySection from '../../(components)/RecoverySection.svelte';
  import { m } from '$sailor/i18n';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  let purgeDialogOpen = $state(false);
  let purgeDialogLoading = $state(false);
  let pendingPurge = $state<{ items: Array<{ id: string; title: string }>; label: string } | null>(
    null
  );

  async function bulkRestore(ids: string[]) {
    if (ids.length === 0) return;
    const results = await Promise.all(
      ids.map((id) =>
        restoreCollectionItem({ collectionSlug: data.slug, itemId: id }).catch(() => ({
          success: false,
          error: 'Failed to restore'
        }))
      )
    );
    const ok = results.filter((r) => r.success).length;
    const failed = results.length - ok;

    if (ok > 0 && failed === 0) {
      toast.success(
        m.toast_items_restored({
          count: ok,
          items: pluralize(ok, data.itemLabels.singular, data.itemLabels.plural)
        })
      );
    } else if (ok > 0 && failed > 0) {
      toast.error(m.toast_restore_partial({ ok, failed }));
    } else {
      toast.error(m.toast_restore_failed());
    }

    await refreshAll();
  }

  function initiatePurge(items: Array<{ id: string; title: string }>) {
    if (items.length === 0) return;
    pendingPurge = {
      items,
      label: items.length === 1 ? items[0].title : `${items.length} items`
    };
    purgeDialogOpen = true;
  }

  async function executePurge() {
    if (!pendingPurge) return;
    purgeDialogLoading = true;
    try {
      const results = await Promise.all(
        pendingPurge.items.map(async (it) => {
          try {
            return await purgeCollectionItem({
              collectionSlug: data.slug,
              itemId: it.id
            });
          } catch {
            return { success: false, error: 'Failed to delete' };
          }
        })
      );
      const ok = results.filter((r) => r.success).length;
      const failed = results.length - ok;

      if (ok > 0 && failed === 0) {
        toast.success(
          m.toast_items_permanent_deleted({
            count: ok,
            items: pluralize(ok, data.itemLabels.singular, data.itemLabels.plural)
          })
        );
      } else if (ok > 0 && failed > 0) {
        toast.error(m.toast_delete_partial({ ok, failed }));
      } else {
        toast.error(m.toast_permanent_delete_failed());
      }

      await refreshAll();
      purgeDialogOpen = false;
      pendingPurge = null;
    } finally {
      purgeDialogLoading = false;
    }
  }
</script>

<svelte:head>
  <title>{m.recovery_breadcrumb_title({ label: data.label })} - Sailor CMS</title>
</svelte:head>

<RecoverySection
  title={data.label}
  description={m.recovery_collections_description()}
  pagination={data.pagination}
  labels={data.itemLabels}
  items={data.items}
  canRestore={data.permissions.restore}
  canPurge={data.permissions.purge}
  onRestore={bulkRestore}
  onPurge={initiatePurge}
/>

<DeleteDialog
  bind:open={purgeDialogOpen}
  itemCount={pendingPurge?.items.length ?? 1}
  labels={data.itemLabels}
  itemName={pendingPurge?.label || ''}
  onConfirm={executePurge}
  isLoading={purgeDialogLoading}
  permanent={true}
/>
