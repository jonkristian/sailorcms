<script lang="ts">
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import { m } from '$sailor/i18n';
  import type {
    BetterAuthResource,
    BetterAuthAction,
    RoleDefinition
  } from 'sailorcms/core/settings/types';

  const { data } = $props();

  const resources: BetterAuthResource[] = ['content', 'files', 'users', 'settings'];
  const actions: BetterAuthAction[] = ['create', 'read', 'update', 'delete'];

  type Row = RoleDefinition & { id: string; isAdmin: boolean; isDefault: boolean };

  const rows = $derived<Row[]>(
    Object.entries(data.roleSettings?.definitions ?? {}).map(([id, role]) => ({
      ...role,
      id,
      isAdmin: data.roleSettings?.adminRoles.includes(id) ?? false,
      isDefault: id === data.roleSettings?.defaultRole
    }))
  );

  // Resources and actions are fixed by the permission model, so each has its own text
  const resourceLabel: Record<BetterAuthResource, () => string> = {
    content: m.settings_roles_resource_content,
    files: m.settings_roles_resource_files,
    users: m.settings_roles_resource_users,
    settings: m.settings_roles_resource_settings
  };
  const actionLabel: Record<BetterAuthAction, () => string> = {
    create: m.settings_roles_action_create,
    read: m.settings_roles_action_read,
    update: m.settings_roles_action_update,
    delete: m.settings_roles_action_delete
  };

  const columns = [
    { key: 'role', label: m.users_col_role() },
    ...resources.map((resource) => ({
      key: resource,
      label: resourceLabel[resource](),
      width: 150
    }))
  ];
</script>

<svelte:head>
  <title>{m.settings_roles_page_title()} - Sailor CMS</title>
</svelte:head>

<Header title={m.settings_nav_roles_label()} description={m.settings_roles_description()} />

<div class="flex flex-col gap-8">
  <SettingsSection
    title={m.settings_roles_card_title()}
    description={m.settings_roles_card_description()}
  >
    <DataTable items={rows} {columns}>
      {#snippet cellRenderer(item: Row, column: { key: string })}
        {#if column.key === 'role'}
          <div class="flex min-w-0 flex-col gap-0.5">
            <span class="flex flex-wrap items-center gap-2">
              <span class="font-medium">{item.name}</span>
              {#if item.isAdmin}<Badge>{m.settings_roles_admin_badge()}</Badge>{/if}
              {#if item.isDefault}
                <Badge variant="secondary">{m.settings_roles_default_badge()}</Badge>
              {/if}
            </span>
            {#if item.description}
              <span class="text-muted-foreground text-[13px] whitespace-normal">
                {item.description}
              </span>
            {/if}
          </div>
        {:else}
          {@const granted = item.permissions?.[column.key as BetterAuthResource] ?? []}
          <span class="flex gap-1">
            {#each actions as action (action)}
              {@const label = actionLabel[action]()}
              <span
                title={granted.includes(action)
                  ? label
                  : m.settings_roles_action_denied({ action: label })}
                aria-hidden="true"
                class={[
                  'flex size-6 items-center justify-center rounded text-[11px] font-semibold uppercase',
                  granted.includes(action)
                    ? 'bg-primary/15 text-primary'
                    : 'bg-muted text-muted-foreground/40'
                ]}
              >
                {label.charAt(0)}
              </span>
            {/each}
            <span class="sr-only">
              {granted.length
                ? granted.map((action) => actionLabel[action]()).join(', ')
                : m.settings_roles_none()}
            </span>
          </span>
        {/if}
      {/snippet}
    </DataTable>
  </SettingsSection>
</div>
