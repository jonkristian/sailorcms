<script lang="ts">
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { formatJson } from 'sailorcms/core/ui/syntax-highlighting';
  import { m } from '$sailor/i18n';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import type { Component } from 'svelte';
  import DatabaseIcon from '@lucide/svelte/icons/database';
  import Globe from '@lucide/svelte/icons/globe';
  import FileJson from '@lucide/svelte/icons/file-json';
  import TableIcon from '@lucide/svelte/icons/table';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  // What a type or table is, which sets its badge's colour
  type Kind =
    'collection' | 'global' | 'block' | 'globalData' | 'blockData' | 'junction' | 'meta' | 'system';
  const tone: Record<Kind, string> = {
    collection: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
    global: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900 dark:text-cyan-200',
    block: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
    globalData:
      'border-cyan-200 bg-transparent text-cyan-600 dark:border-cyan-800 dark:text-cyan-400',
    blockData:
      'border-purple-200 bg-transparent text-purple-600 dark:border-purple-800 dark:text-purple-400',
    junction: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
    meta: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200',
    system: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
  };

  type ContentType = {
    id: string;
    name: string;
    slug: string;
    type: string;
    kind: Kind;
    description: string | null;
    schema: string;
  };

  const typeColumns = [
    { key: 'name', label: m.settings_db_col_name() },
    { key: 'type', label: m.settings_db_col_type(), width: 140 },
    { key: 'description', label: '' }
  ];
  const tableColumns = [
    { key: 'name', label: m.settings_db_col_name() },
    { key: 'type', label: m.settings_db_col_type(), width: 180 },
    { key: 'rowCount', label: m.settings_db_col_rows(), width: 100 }
  ];

  // A row of collection_types, global_types or block_types
  type TypeRow = {
    id: string;
    name: string;
    name_plural?: string;
    slug: string;
    description?: string | null;
    schema?: string | null;
    data_type?: string | null;
    options?: any;
  };

  const collections = $derived<ContentType[]>(
    data.collectionTypes.map((c: TypeRow) => ({
      id: c.id,
      name: c.name_plural ?? c.slug,
      slug: c.slug,
      type: m.settings_db_badge_collection(),
      kind: 'collection',
      description: c.description ?? null,
      schema: c.schema ?? ''
    }))
  );
  const globals = $derived<ContentType[]>(
    data.globalTypes.map((g: TypeRow) => ({
      id: g.id,
      name: g.name_plural ?? g.slug,
      slug: g.slug,
      type: getGlobalType(g.data_type ?? null, g.options ?? null),
      kind: 'global',
      description: g.description ?? null,
      schema: g.schema ?? ''
    }))
  );
  const blocks = $derived<ContentType[]>(
    data.blockTypes.map((b: TypeRow) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      type: m.settings_db_badge_block(),
      kind: 'block',
      description: b.description ?? null,
      schema: b.schema ?? ''
    }))
  );

  // Meta tables last; DataTable keys rows by id
  const metaTables = ['block_types', 'collection_types', 'global_types'];
  const tables = $derived(
    data.tables
      .map((table) => ({ ...table, id: table.name, ...getTableType(table.name) }))
      .sort((a, b) => Number(metaTables.includes(a.name)) - Number(metaTables.includes(b.name)))
  );

  const stats = $derived<{ label: string; count: number; icon: Component; color: string }[]>([
    {
      label: m.settings_db_stat_collections(),
      count: collections.length,
      icon: DatabaseIcon,
      color: 'text-blue-600 dark:text-blue-400'
    },
    {
      label: m.settings_db_stat_globals(),
      count: globals.length,
      icon: Globe,
      color: 'text-cyan-600 dark:text-cyan-400'
    },
    {
      label: m.settings_db_stat_blocks(),
      count: blocks.length,
      icon: FileJson,
      color: 'text-purple-600 dark:text-purple-400'
    },
    {
      label: m.settings_db_stat_tables(),
      count: tables.length,
      icon: TableIcon,
      color: 'text-muted-foreground'
    }
  ]);

  let selected = $state<ContentType | null>(null);

  function schemaHtml(schema: string) {
    try {
      return formatJson(JSON.parse(schema));
    } catch {
      return formatJson(schema);
    }
  }

  function capitalize(text: string) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  const globalTypeLabel: Record<string, () => string> = {
    flat: m.settings_db_global_flat,
    repeatable: m.settings_db_global_repeatable,
    relational: m.settings_db_global_relational,
    nestable: m.settings_db_global_nestable
  };

  function getGlobalType(dataType: string | null, options: string | null): string {
    let type = dataType ?? '';
    try {
      if (type === 'repeatable' && JSON.parse(options || '{}').nestable) type = 'nestable';
    } catch {
      // Unreadable options: fall back to the stored type
    }
    return globalTypeLabel[type]?.() ?? m.globals_badge_global();
  }

  function getTableType(tableName: string): { type: string; kind: Kind } {
    if (metaTables.includes(tableName)) return { type: m.settings_db_type_meta(), kind: 'meta' };

    if (tableName.startsWith('global_')) {
      const isGlobal = data.globalTypes.some(
        (g: TypeRow) => g.slug === tableName.replace('global_', '')
      );
      if (isGlobal) return { type: m.globals_badge_global(), kind: 'global' };
      // A global's item table, e.g. global_menus_items
      const parts = tableName.split('_');
      return {
        type: m.settings_db_type_data({
          name: parts.length > 2 ? capitalize(parts[1]) : m.globals_badge_global()
        }),
        kind: 'globalData'
      };
    }
    if (tableName.startsWith('collection_')) {
      return { type: m.settings_db_badge_collection(), kind: 'collection' };
    }
    if (tableName.startsWith('junction_')) {
      return { type: m.settings_db_type_junction(), kind: 'junction' };
    }
    if (tableName.startsWith('block_')) {
      const blockSlug = tableName.replace('block_', '');
      const isBlock = data.blockTypes.some((block: TypeRow) => {
        const name = block.name.toLowerCase();
        return (
          name.replace(/\s+/g, '_') === blockSlug ||
          name.replace(/\s+/g, '-') === blockSlug.replace(/_/g, '-') ||
          name.replace(/\s.*/, '') === blockSlug
        );
      });
      if (isBlock) return { type: m.settings_db_badge_block(), kind: 'block' };
      const parts = tableName.split('_');
      return {
        type: m.settings_db_type_data({
          name: parts.length > 2 ? capitalize(parts[1]) : m.settings_db_badge_block()
        }),
        kind: 'blockData'
      };
    }
    return { type: m.settings_db_type_system(), kind: 'system' };
  }
</script>

<svelte:head>
  <title>{m.settings_db_page_title()} - Sailor CMS</title>
</svelte:head>

{#snippet section(title: string, description: string, items: ContentType[])}
  {#if items.length > 0}
    <SettingsSection {title} {description}>
      <DataTable {items} columns={typeColumns} onRowClick={(item) => (selected = item)}>
        {#snippet cellRenderer(item: ContentType, column: { key: string })}
          {#if column.key === 'name'}
            <span class="flex items-baseline gap-2">
              <span class="truncate font-medium">{item.name}</span>
              <span class="text-muted-foreground truncate font-mono text-xs">{item.slug}</span>
            </span>
          {:else if column.key === 'type'}
            <Badge variant="secondary" class={tone[item.kind]}>{item.type}</Badge>
          {:else if column.key === 'description'}
            <span class="text-muted-foreground block truncate text-sm" title={item.description}>
              {item.description}
            </span>
          {/if}
        {/snippet}
      </DataTable>
    </SettingsSection>
  {/if}
{/snippet}

<Header title={m.settings_nav_database_label()} description={m.settings_db_description()} />

<div class="flex flex-col gap-8">
  <p class="flex flex-wrap gap-x-6 gap-y-1 text-sm">
    {#each stats as stat (stat.label)}
      <span class="flex items-center gap-1.5">
        <stat.icon class={['size-4', stat.color]} />
        <span class="font-semibold tabular-nums">{stat.count}</span>
        <span class="text-muted-foreground">{stat.label}</span>
      </span>
    {/each}
  </p>

  {@render section(
    m.settings_db_stat_collections(),
    m.settings_db_collections_description(),
    collections
  )}
  {@render section(m.settings_db_stat_globals(), m.settings_db_globals_description(), globals)}
  {@render section(m.settings_db_stat_blocks(), m.settings_db_blocks_description(), blocks)}

  {#if tables.length > 0}
    <SettingsSection
      title={m.settings_db_table_count_title({ count: tables.length })}
      description={m.settings_db_tables_description()}
    >
      <DataTable items={tables} columns={tableColumns} dense>
        {#snippet cellRenderer(table: (typeof tables)[number], column: { key: string })}
          {#if column.key === 'name'}
            <span class="font-mono text-sm">{table.name}</span>
          {:else if column.key === 'type'}
            <Badge variant="secondary" class={tone[table.kind]}>{table.type}</Badge>
          {:else if column.key === 'rowCount'}
            <span class="text-sm tabular-nums">{table.rowCount}</span>
          {/if}
        {/snippet}
      </DataTable>
    </SettingsSection>
  {/if}
</div>

<Dialog.Root
  open={selected !== null}
  onOpenChange={(open) => {
    if (!open) selected = null;
  }}
>
  <Dialog.Content class="sm:max-w-3xl">
    {#if selected}
      <Dialog.Header>
        <Dialog.Title>{selected.name}</Dialog.Title>
        <Dialog.Description>{selected.type} · {selected.slug}</Dialog.Description>
      </Dialog.Header>
      <div class="max-h-[60vh] min-h-24 overflow-auto rounded-md border p-3 text-xs">
        {#await schemaHtml(selected.schema)}
          <WakeLoader label={m.common_loading()} />
        {:then html}
          {@html html}
        {/await}
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => (selected = null)}>{m.common_close()}</Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
