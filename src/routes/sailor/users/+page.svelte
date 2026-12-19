<script lang="ts">
  import RoleBadge from 'sailorcms/components/sailor/RoleBadge.svelte';
  import Page from 'sailorcms/components/sailor/Page.svelte';
  import SearchField from 'sailorcms/components/sailor/SearchField.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { generateUUID } from 'sailorcms/core/utils/common';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import BulkActionsBar from 'sailorcms/components/sailor/table/BulkActionsBar.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import UserAvatar from 'sailorcms/components/sailor/UserAvatar.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import UserBulkDeleteDialog from './(components)/UserBulkDeleteDialog.svelte';
  import OrphanedContentNotice from './(components)/OrphanedContentNotice.svelte';
  import { useBulkSelection } from 'sailorcms/composables/useBulkSelection.svelte';
  import { useTableFilters } from 'sailorcms/composables/useTableFilters.svelte';
  import { formatTableDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { m } from '$sailor/i18n';

  const { data } = $props();

  const tableFilters = useTableFilters({ baseUrl: '/sailor/users', config: { search: true } });

  // You can't select or delete yourself
  const me = $derived(page.data?.user?.id);
  const selectableUsers = $derived(data.users.filter((user) => user.id !== me));
  const selection = useBulkSelection(() => selectableUsers);

  // Who the delete dialog is for: the selection, or one row's own delete
  let deleteIds = $state<string[]>([]);
  let deleteOpen = $state(false);
  let deleteLoading = $state(false);

  function askDelete(ids: string[]) {
    deleteIds = ids;
    deleteOpen = true;
  }

  const columns = [
    { key: 'title', label: m.users_col_name(), sortable: true },
    { key: 'role', label: m.users_col_role(), sortable: true },
    { key: 'created_at', label: m.users_col_created(), sortable: true }
  ];

  // DataTable links and sorts by `title`
  const rows = $derived(data.users.map((user) => ({ ...user, title: user.name })));

  const edit = (id: string) => goto(`/sailor/users/${id}`);
</script>

<svelte:head>
  <title>{m.users_page_title()} - Sailor CMS</title>
</svelte:head>

<Page>
  <Header
    title={m.users_page_title()}
    description={m.users_page_description()}
    itemCount={data.pagination?.totalItems ?? data.users.length}
    showAddButton={true}
    showCountBadge={true}
    addButtonAction={() => goto(`/sailor/users/${generateUUID()}`)}
  />

  {#if data.orphanedCount > 0}
    <OrphanedContentNotice count={data.orphanedCount} candidates={data.transferCandidates} />
  {/if}

  <BulkActionsBar
    selectedCount={selection.selectedCount}
    totalCount={selection.totalCount}
    labels={{ singular: m.common_user_singular(), plural: m.common_user_plural() }}
    onClear={selection.clearSelection}
    actions={[
      {
        label: m.common_delete(),
        icon: Trash2,
        variant: 'destructive',
        onClick: () => askDelete(selection.selectedItems)
      }
    ]}
  >
    {#snippet filters()}
      <SearchField
        bind:value={tableFilters.searchQuery}
        oninput={tableFilters.handleSearchInput}
        placeholder={m.filter_placeholder()}
        class="w-full sm:w-72"
      />
    {/snippet}
  </BulkActionsBar>

  <DataTable
    {columns}
    items={rows}
    selectable={true}
    selectedItems={selection.selectedItems}
    onSelect={selection.handleSelect}
    onSelectAll={selection.handleSelectAll}
    isDeleteDisabled={(user) => user.id === me}
  >
    {#snippet cellRenderer(item: any, column: any)}
      {#if column.key === 'title'}
        <!-- The person, then their email beneath, like a title over its slug -->
        <div class="flex min-w-0 items-center gap-3">
          <UserAvatar name={item.name} image={item.image} highlight={item.id === me} />
          <div class="min-w-0">
            <a
              href="/sailor/users/{item.id}"
              class="hover:text-primary-ink block truncate font-medium"
              title={item.name || item.email}
            >
              {item.name || item.email}
            </a>
            <span class="text-muted-foreground block truncate text-xs">{item.email}</span>
          </div>
        </div>
      {:else if column.key === 'role'}
        <!-- As stored: a role has no translation, and custom ones (content-manager) would
             only be mangled by capitalising -->
        <RoleBadge role={item.role} />
      {:else if column.key === 'created_at'}
        <span class="text-muted-foreground text-hint whitespace-nowrap">
          {formatTableDate(item.created_at, getUserLocale())}
        </span>
      {:else}
        {item[column.key] || '-'}
      {/if}
    {/snippet}
    {#snippet rowActions(item: any)}
      <IconAction icon={Pencil} label={m.table_action_edit()} onclick={() => edit(item.id)} />
      {#if item.id !== me}
        <IconAction icon={Trash2} label={m.common_delete()} onclick={() => askDelete([item.id])} />
      {/if}
    {/snippet}
    {#snippet footer()}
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
  </DataTable>
</Page>

<!-- Deleting a user hands their content to someone else, so it has its own dialog -->
<UserBulkDeleteDialog
  bind:open={deleteOpen}
  userIds={deleteIds}
  availableUsers={data.transferCandidates}
  bind:isLoading={deleteLoading}
  onSuccess={() => {
    selection.clearSelection();
    goto(page.url.href, { refreshAll: true });
  }}
  onCancel={() => (deleteOpen = false)}
/>
