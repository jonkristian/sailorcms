<script lang="ts">
  import SearchField from 'sailorcms/components/sailor/SearchField.svelte';
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { toast } from 'sailorcms/core/ui/toast';
  import { refreshAll } from '$app/navigation';
  import DeleteDialog from 'sailorcms/components/sailor/dialogs/DeleteDialog.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import { useTableFilters } from 'sailorcms/composables/useTableFilters.svelte';
  import { deleteTag } from 'sailorcms/remote/tags.remote.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import { m } from '$sailor/i18n';
  import { pluralize } from 'sailorcms/utils/ui/text';

  let { data } = $props();

  type Tag = (typeof data.tags)[number];

  let deleteDialogOpen = $state(false);
  let deleteDialogLoading = $state(false);
  let pendingDeleteTag: { id: string; name: string } | null = $state(null);

  const tableFilters = useTableFilters({
    baseUrl: '/sailor/settings/tags',
    config: { search: true }
  });

  const columns = [
    { key: 'name', label: m.settings_db_col_name() },
    { key: 'usage', label: m.settings_taggables_col_usage() }
  ];

  function handleDeleteTag(tag: { id: string; name: string }) {
    pendingDeleteTag = tag;
    deleteDialogOpen = true;
  }

  async function executeDeleteTag() {
    if (!pendingDeleteTag) return;

    deleteDialogLoading = true;
    try {
      const result = await deleteTag({ tagId: pendingDeleteTag.id });

      if (result.success) {
        toast.success(m.toast_tag_deleted_named({ name: pendingDeleteTag.name }));
        await refreshAll();
        deleteDialogOpen = false;
      } else {
        throw new Error(result.error || m.toast_delete_tag_failed());
      }
    } catch (error) {
      console.error('Failed to delete tag:', error);
      toast.error(m.toast_delete_tag_failed());
    } finally {
      deleteDialogLoading = false;
    }
  }
</script>

<svelte:head>
  <title>{m.settings_taggables_page_title()} - Sailor CMS</title>
</svelte:head>

<Header title={m.settings_nav_tags_label()} description={m.settings_taggables_description()} />

<div class="flex flex-col gap-8">
  <SettingsSection
    title={m.settings_taggables_all_heading()}
    meta={m.settings_taggables_stats({ inUse: data.stats.inUse, unused: data.stats.unused })}
  >
    <SearchField
      bind:value={tableFilters.searchQuery}
      oninput={tableFilters.handleSearchInput}
      placeholder={m.filter_placeholder()}
      class="w-full sm:w-72"
    />

    <DataTable items={data.tags} {columns} footer={data.pagination ? pagination : undefined}>
      {#snippet cellRenderer(item: Tag, column: { key: string })}
        {#if column.key === 'name'}
          <Badge variant="outline">{item.name}</Badge>
        {:else if column.key === 'usage'}
          {@const totalUses = item.usage.reduce((sum, u) => sum + u.usage_count, 0)}
          <span class="text-muted-foreground text-sm">
            {item.usage.length > 0
              ? m.settings_taggables_usage_summary({
                  count: totalUses,
                  times: pluralize(totalUses, m.common_time_singular(), m.common_time_plural()),
                  typeCount: item.usage.length,
                  types: pluralize(
                    item.usage.length,
                    m.common_entity_type_singular(),
                    m.common_entity_type_plural()
                  )
                })
              : m.settings_taggables_not_used()}
          </span>
        {/if}
      {/snippet}
      {#snippet rowActions(item: Tag)}
        <IconAction
          icon={Trash2}
          label={m.common_delete()}
          onclick={() => handleDeleteTag({ id: item.id, name: item.name })}
        />
      {/snippet}
      {#snippet empty()}
        <p class="text-muted-foreground text-sm">
          {data.searchQuery ? m.table_no_results() : m.settings_taggables_no_tags()}
        </p>
      {/snippet}
    </DataTable>
  </SettingsSection>
</div>

{#snippet pagination()}
  {#if data.pagination}
    <Pagination
      class=""
      {...data.pagination}
      useUrlNavigation
      showTotalItems
      showPageSizeSelector
    />
  {/if}
{/snippet}

<DeleteDialog
  bind:open={deleteDialogOpen}
  itemCount={1}
  labels={{ singular: m.common_tag_singular(), plural: m.common_tag_plural() }}
  itemName={pendingDeleteTag?.name}
  onConfirm={executeDeleteTag}
  isLoading={deleteDialogLoading}
/>
