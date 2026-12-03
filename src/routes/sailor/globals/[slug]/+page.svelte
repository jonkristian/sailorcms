<script lang="ts">
  import PrefillNotice from 'sailorcms/components/sailor/PrefillNotice.svelte';
  import type { PageData } from './$types';
  import { toast, toastResult } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import { goto } from '$app/navigation';
  import { refreshAll } from '$app/navigation';
  import { TableView, RepeatableNestedView, RepeatableInlineView } from '../(components)';
  import GlobalEditor from '../(components)/GlobalEditor.svelte';
  import SaveActions from 'sailorcms/components/sailor/SaveActions.svelte';
  import EditorEyebrow from 'sailorcms/components/sailor/editor/EditorEyebrow.svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import { FoldState, parentIds } from 'sailorcms/components/sailor/fold-state.svelte';
  import { untrack } from 'svelte';
  import { generateUUID } from 'sailorcms/core/utils/common';
  import { deleteGlobalItem, reorderGlobalItems, saveGlobal } from '../data.remote.js';
  import OverlayLoader from 'sailorcms/components/sailor/OverlayLoader.svelte';

  const { data }: { data: PageData } = $props();

  let items = $derived(data.items);

  // Store the nestable add function when available
  let nestableAddFunction: (() => void) | null = $state(null);
  let inlineAddFunction: (() => void) | null = $state(null);
  let inlineSaveFunction: (() => Promise<void>) | null = $state(null);
  // Which items are open, for the header's open or close all: a tree's parents,
  // remembered per global, or an inline list's rows for this visit. Rebuilt only when
  // the global or its kind of list changes, not on every reload of its data.
  const foldKind = $derived.by(() => {
    const options = data.global.options ?? {};
    if (data.global.dataType !== 'repeatable') return null;
    if (options.nestable)
      return `${data.global.slug}:${options.view === 'table' ? 'shut' : 'open'}`;
    if (options.inline) return `${data.global.slug}:rows`;
    return null;
  });
  const fold = $derived.by(() => {
    const kind = foldKind;
    if (!kind) return null;
    const [slug, start] = kind.split(':');
    return untrack(() =>
      start === 'rows'
        ? new FoldState({ startOpen: false, ids: () => items.map((item) => item.id) })
        : new FoldState({
            key: `global_${slug}`,
            startOpen: start === 'open',
            ids: () => parentIds(items)
          })
    );
  });
  // Inline rows with edits waiting for Save; the button shows only then
  let inlineUnsaved = $state(0);

  async function saveInline() {
    if (submitting || !inlineSaveFunction) return;
    submitting = true;
    try {
      await inlineSaveFunction();
    } finally {
      submitting = false;
    }
  }

  // Draft values for the nested view's add form
  let formData: Record<string, any> = $state({});
  let submitting = $state(false);

  let canCreate = $derived(data.permissions.globals.create);

  // Handle delete item
  async function handleDelete(itemId: string) {
    try {
      const result = await deleteGlobalItem({
        globalSlug: data.global.slug,
        itemId: itemId
      });

      if (toastResult(result, m.toast_item_deleted, m.toast_delete_item_failed)) {
        // Refresh the page data to reflect the changes
        await refreshAll();
      }
    } catch (error) {
      toast.error(m.toast_delete_item_failed());
    }
  }

  // Handle bulk delete (without individual confirmations)
  async function handleBulkDelete(itemIds: string[]) {
    try {
      const results = [];

      // Delete each item without individual confirmations
      for (const itemId of itemIds) {
        const result = await deleteGlobalItem({
          globalSlug: data.global.slug,
          itemId: itemId
        });

        results.push({
          id: itemId,
          success: result.success,
          error: result.success ? null : result.error
        });
      }

      const successCount = results.filter((r) => r.success).length;
      const errorCount = results.filter((r) => !r.success).length;

      if (successCount > 0) {
        toast.success(
          m.toast_items_deleted_count({
            count: successCount,
            items: pluralize(successCount, m.common_item_singular(), m.common_item_plural())
          })
        );
        await refreshAll();
      }

      if (errorCount > 0) {
        const firstError =
          results.find((r) => !r.success)?.error || m.toast_delete_some_items_failed();
        toast.error(firstError);
      }
    } catch (error) {
      toast.error(m.toast_delete_some_items_failed());
    }
  }

  async function handleReorder(newItems: any[]) {
    try {
      const result = await reorderGlobalItems({
        globalSlug: data.global.slug,
        items: newItems.map((item) => ({ id: item.id, parent_id: item.parent_id ?? null }))
      });

      if (result.success) {
        await refreshAll();
      } else {
        toast.error(result.error || m.toast_sort_order_update_failed());
      }
    } catch {
      toast.error(m.toast_sort_order_update_failed());
    }
  }

  // Drag-to-reparent from the table view. `DataTable` reports the moved item
  // and its new parent; the reorder command already accepts `parent_id`, so
  // this reuses the same write path as a plain reorder.
  async function handleNestChange(draggedId: string, newParentId: string | null, newIndex: number) {
    const source = items.find((i: any) => i.id === draggedId);
    if (!source) return;

    const without = items.filter((i: any) => i.id !== draggedId);
    const moved = { ...source, parent_id: newParentId };

    // `newIndex` counts siblings under `newParentId`, but the list sent to the
    // server is flat — every item in the global, in sort order, with hierarchy
    // carried by `parent_id`. Using the sibling index directly landed the row
    // wherever unrelated items happened to sit, so a drop moved it a slot or
    // two instead of where it was aimed. Translate through the sibling that
    // should end up after it, falling back to just past the last one.
    const siblings = without.filter((i: any) => (i.parent_id ?? null) === (newParentId ?? null));
    const follower = siblings[newIndex];
    const at = follower
      ? without.findIndex((i: any) => i.id === follower.id)
      : siblings.length
        ? without.findIndex((i: any) => i.id === siblings[siblings.length - 1].id) + 1
        : without.length;

    without.splice(at, 0, moved);
    await handleReorder(without);
  }

  // Only wired up for TableView paths; nested/inline views supply their own add fns.
  function handleAddNew() {
    goto(`/sailor/globals/${data.global.slug}/${generateUUID()}`);
  }
</script>

<svelte:head>
  <title>{data.global.name.plural} - Sailor CMS</title>
</svelte:head>

<OverlayLoader>
  {#key `${data.global.slug}:${data.currentLocale}`}
    {#if data.global.dataType === 'flat'}
      <!-- A flat global (like Settings) is edited in place -->
      <GlobalEditor
        global={data.global}
        item={data.existingData}
        title={data.global.name.plural}
        description={data.global.description}
        back={{ label: m.nav_globals(), href: '/sailor/globals' }}
        locale={data}
        readonly={!!data.global.options?.readonly || !data.permissions.globals.update}
        save={(values) =>
          saveGlobal({
            globalSlug: data.global.slug,
            data: values,
            locale: data.currentLocale ?? undefined
          })}
      />
    {:else}
      <div class="container mx-auto px-6">
        <Header
          title={data.global.name.plural}
          description={data.global.description}
          itemCount={items.length}
          showAddButton={canCreate && !data.global.options?.readonly}
          showCountBadge
          addButtonAction={data.global.options?.view === 'table'
            ? handleAddNew
            : data.global.dataType === 'repeatable' && data.global.options?.nestable
              ? nestableAddFunction || (() => {})
              : data.global.dataType === 'repeatable' && data.global.options?.inline
                ? inlineAddFunction || (() => {})
                : handleAddNew}
          showExpandCollapseButton={!!fold?.any}
          expanded={fold?.allOpen}
          expandCollapseAction={(open) => fold?.setAll(open)}
          {submitting}
        >
          {#snippet primary()}
            {#if inlineUnsaved > 0}
              <SaveActions onSave={saveInline} {submitting} unsaved={inlineUnsaved} />
            {/if}
          {/snippet}
          {#snippet eyebrow()}
            <EditorEyebrow
              back={{ label: m.nav_globals(), href: '/sailor/globals' }}
              locales={data.localized ? data.availableLocales : []}
              current={data.currentLocale}
              translated={data.translatedLocales}
            />
          {/snippet}
        </Header>
        <PrefillNotice from={data.existingData?._localePrefilledFrom} locale={data.currentLocale} />
        {#if data.global.dataType === 'repeatable' && data.global.options?.view === 'table'}
          <!-- TableView with hierarchy: columns + filtering, still drag-to-reorder
             and drag-to-reparent. Opt in with `options.view: 'table'`. -->
          <TableView
            global={data.global}
            {items}
            onAddNew={handleAddNew}
            onDelete={handleDelete}
            onBulkDelete={handleBulkDelete}
            sortable={!!data.global.options?.sortable}
            nestable={!!data.global.options?.nestable}
            onReorder={handleReorder}
            onNestChange={handleNestChange}
            pagination={data.pagination}
            fold={fold ?? undefined}
          />
        {:else if data.global.dataType === 'repeatable' && data.global.options?.nestable}
          <!-- RepeatableNestedView: Repeatable Global with hierarchy (like Categories) -->
          <RepeatableNestedView
            global={data.global}
            {items}
            bind:formData
            bind:addFn={nestableAddFunction}
            fold={fold ?? undefined}
            locale={data.currentLocale}
            permissions={data.permissions}
          />
        {:else if data.global.dataType === 'repeatable' && data.global.options?.inline}
          <!-- RepeatableInlineView: Repeatable Global with inline editing (like FAQs) -->
          <RepeatableInlineView
            global={data.global}
            {items}
            bind:addFn={inlineAddFunction}
            bind:saveFn={inlineSaveFunction}
            fold={fold ?? undefined}
            bind:unsaved={inlineUnsaved}
            locale={data.currentLocale}
            permissions={data.permissions}
          />
        {:else if data.global.dataType === 'repeatable'}
          <!-- TableView: Repeatable Global with separate edit pages (simple repeatable) -->
          <TableView
            global={data.global}
            {items}
            onAddNew={handleAddNew}
            onDelete={handleDelete}
            onBulkDelete={handleBulkDelete}
            sortable={!!data.global.options?.sortable}
            onReorder={handleReorder}
            pagination={data.pagination}
          />
        {:else if data.global.dataType === 'relational'}
          <!-- TableView: Relational Global with separate edit pages (like Menus) -->
          <TableView
            global={data.global}
            {items}
            onAddNew={handleAddNew}
            onDelete={handleDelete}
            onBulkDelete={handleBulkDelete}
            sortable={!!data.global.options?.sortable}
            onReorder={handleReorder}
            pagination={data.pagination}
          />
        {:else}
          <!-- Fallback for unknown dataType -->
          <div class="rounded-lg border border-dashed border-red-300 p-4 text-center text-red-500">
            Unknown dataType: {data.global.dataType}
          </div>
        {/if}
      </div>
    {/if}
  {/key}
</OverlayLoader>
