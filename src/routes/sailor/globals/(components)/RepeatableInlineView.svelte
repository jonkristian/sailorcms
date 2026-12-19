<script lang="ts">
  import { deleteItems } from './delete-items';
  import GlobalEmpty from './GlobalEmpty.svelte';
  import FieldRenderer from 'sailorcms/components/sailor/fields/FieldRenderer.svelte';
  import { toast, requirePermission } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { refreshAll } from '$app/navigation';
  import { generateUUID } from 'sailorcms/core/utils/common';
  import NestedList from 'sailorcms/components/sailor/dnd/NestedList.svelte';
  import type { FlatItem } from 'sailorcms/components/sailor/dnd/types.ts';
  import { getDisplayTitle } from 'sailorcms/core/content/display';
  import { getCurrentTimestamp } from 'sailorcms/core/utils/date';
  import DraggableCard from 'sailorcms/components/sailor/DraggableCard.svelte';
  import { relationBadges } from 'sailorcms/core/ui/relation-badge';
  import { SvelteMap } from 'svelte/reactivity';
  import { FoldState } from 'sailorcms/components/sailor/fold-state.svelte';
  import { useUnsavedChanges } from 'sailorcms/core/hooks/unsaved-changes.svelte';
  import { saveGlobals, reorderGlobalItems, updateGlobalItemStatus } from '../data.remote.js';
  import SaveConflictDialog from 'sailorcms/components/sailor/dialogs/SaveConflictDialog.svelte';
  import type { SaveConflict } from 'sailorcms/core/content/save';

  let {
    global,
    items = [],
    addFn = $bindable<(() => void) | null>(null),
    saveFn = $bindable<(() => Promise<void>) | null>(null),
    fold: foldProp,
    unsaved = $bindable(0),
    locale,
    permissions
  }: {
    global: any;
    items: any[];
    addFn?: (() => void) | null;
    saveFn?: (() => Promise<void>) | null;
    /** Which rows are open, when the page keeps it for its open or close all button. */
    fold?: FoldState;
    /** How many rows have edits waiting for Save. */
    unsaved?: number;
    /** The language being edited, for localized globals. */
    locale?: string | null;
    permissions: {
      globals: {
        create: boolean;
        update: boolean;
        delete: boolean;
        view: boolean;
      };
    };
  } = $props();

  // Use permissions passed from layout
  let canDelete = $derived(permissions.globals.delete);
  let canUpdate = $derived(permissions.globals.update);
  let canCreate = $derived(permissions.globals.create);

  // Moving rows and switching status save straight away; text edits and new rows wait for
  // Save. Those wait here, laid over the saved rows so a reload doesn't lose them.
  const pending = new SvelteMap<string, FlatItem>();
  // Statuses just switched, until the reload shows them
  const switched = new SvelteMap<string, string>();
  // The order just dragged, which also places new rows that aren't saved yet
  let moved = $state<string[] | null>(null);
  useUnsavedChanges(() => pending.size > 0);

  const isSaved = (id: string) => items.some((item: any) => item.id === id);

  const localItems: FlatItem[] = $derived.by(() => {
    const rows: FlatItem[] = items.map((item: Record<string, any>) => {
      const row = pending.get(item.id) ?? { ...item, name: getDisplayTitle(item, global) };
      const status = switched.get(item.id);
      return (status ? { ...row, status } : row) as FlatItem;
    });
    for (const [id, row] of pending) if (!isSaved(id)) rows.push(row);
    if (!moved) return rows;
    const order = moved;
    const at = (id: string) => (order.includes(id) ? order.indexOf(id) : Infinity);
    return rows.toSorted((a, b) => at(a.id) - at(b.id));
  });

  // The version each edited row was loaded at, for the save to check against
  const versions = new Map<string, unknown>();

  function edit(row: FlatItem) {
    if (!versions.has(row.id)) {
      versions.set(row.id, items.find((item: any) => item.id === row.id)?.updated_at ?? null);
    }
    pending.set(row.id, row);
    unsaved = pending.size;
  }

  function forget(id: string) {
    pending.delete(id);
    versions.delete(id);
    unsaved = pending.size;
  }

  // A save refused because someone else saved one of the rows after they were loaded
  let conflict = $state<SaveConflict | null>(null);
  let conflictOpen = $state(false);
  let conflictSaving = $state(false);
  const ownFold = new FoldState({ startOpen: false, ids: () => localItems.map((item) => item.id) });
  const fold = $derived(foldProp ?? ownFold);

  // Generate form fields based on global definition (excluding core fields except title)
  const getFormFields = (global: any) => {
    return Object.entries(global.fields)
      .filter(([key, field]: [string, any]) => !field.core || key === 'title')
      .map(([key, field]: [string, any]) => ({ key, field }));
  };

  let formFields = $derived(getFormFields(global));

  // Status toggle metadata for the inline status pill on each row. Only enabled
  // when the template declares a `status` field with at least two options —
  // otherwise the pill stays hidden and the row falls back to the form-only
  // status editor.
  let statusFieldDef = $derived(global.fields?.status);
  let statusOptions = $derived(
    Array.isArray(statusFieldDef?.options) ? statusFieldDef.options : undefined
  );
  let statusToggleEnabled = $derived(!!statusOptions && statusOptions.length >= 2);

  async function handleStatusToggle(itemId: string, next: string) {
    if (!requirePermission(canUpdate, m.toast_perm_save_items)) return;
    const row = pending.get(itemId);
    if (row) pending.set(itemId, { ...row, status: next });
    // A new row has nothing on the server yet; its status saves with it
    if (!isSaved(itemId)) return;

    switched.set(itemId, next);
    try {
      const result = await updateGlobalItemStatus({
        globalSlug: global.slug,
        itemId,
        status: next
      });
      if (!result.success) throw new Error(result.error || m.toast_save_items_failed());
      await refreshAll();
    } catch (error) {
      console.error('Error updating status:', error);
      toast.error(m.toast_save_items_failed());
    } finally {
      switched.delete(itemId);
    }
  }

  addFn = addItem;
  saveFn = () => saveAllItems();

  // A drag saves the new order straight away
  async function handleDataChange(updatedData: FlatItem[]) {
    const previous = moved;
    moved = updatedData.map((item) => item.id);
    const saved = updatedData.filter((item) => isSaved(item.id));
    if (!saved.length) return;
    try {
      const result = await reorderGlobalItems({
        globalSlug: global.slug,
        items: saved.map((item) => ({ id: item.id, parent_id: null })),
        locale: locale ?? undefined
      });
      if (!result.success) throw new Error(result.error);
      await refreshAll();
    } catch {
      moved = previous;
      toast.error(m.toast_sort_order_update_failed());
    }
  }

  const handleRemoveItem = (nodeId: string) => handleBulkDelete([nodeId]);

  /** Unsaved rows only need forgetting; saved ones are deleted on the server first. */
  async function handleBulkDelete(nodeIds: string[]) {
    if (!requirePermission(canDelete, m.toast_perm_delete_items)) return;
    const saved = nodeIds.filter((id) => isSaved(id));
    if (saved.length && !(await deleteItems(global.slug, saved))) return;
    for (const id of nodeIds) forget(id);
  }

  // Add new item
  function addItem() {
    if (!requirePermission(canCreate, m.toast_perm_create_items)) return;

    const newItem: FlatItem = {
      id: generateUUID(),
      sort: localItems.length,
      created_at: null, // Don't set created_at until saved
      updated_at: getCurrentTimestamp()
    };

    // Initialize ALL fields (both core and custom) with default values
    Object.entries(global.fields).forEach(([key, field]: [string, any]) => {
      if (field.default !== undefined) {
        newItem[key] = field.default;
      } else if (field.type === 'array') {
        newItem[key] = [];
      } else if (key === 'title') {
        // For title field, provide a meaningful default
        newItem[key] = `New ${global.name.singular}`;
      } else if (key === 'slug') {
        // For slug field, generate from title
        newItem[key] = `new-${global.name.singular.toLowerCase()}-${Date.now()}`;
      } else if (key === 'status') {
        // Globals default to 'published' when the template hasn't declared
        // an explicit `status.default` — taxonomy / list-style content is
        // usually publishable on creation. Collections keep the
        // editorial-style 'draft' default in their own form path.
        newItem[key] = 'published';
      } else {
        newItem[key] = '';
      }
    });

    // Set the display name using the utility function
    newItem.name = getDisplayTitle(newItem, global);

    edit(newItem);
    fold.open(newItem.id);
  }

  function handleFieldChange(itemId: string, fieldKey: string, value: any) {
    const row = localItems.find((item) => item.id === itemId);
    if (!row) return;
    const updated: FlatItem = { ...row, [fieldKey]: value, updated_at: getCurrentTimestamp() };
    if (fieldKey === global?.options?.titleField) updated.name = getDisplayTitle(updated, global);
    edit(updated);
  }

  // Get title value for slug generation
  function getTitleValue(item: any, fieldKey: string) {
    if (fieldKey === 'slug' && item.title) {
      return item.title;
    }
    return null;
  }

  // Save the rows waiting for it, at the places they now sit. `overwrite` saves over
  // someone else's save.
  async function saveAllItems(overwrite = false) {
    if (!requirePermission(canUpdate, m.toast_perm_save_items)) return;
    if (!pending.size) return;

    try {
      const itemsToSave = localItems.flatMap((item, index) => {
        if (!pending.has(item.id)) return [];
        const { name, ...row } = item;
        return [{ ...row, sort: index }];
      });

      const result = await saveGlobals({
        globalSlug: global.slug,
        items: itemsToSave,
        locale: locale ?? undefined,
        expected: overwrite ? undefined : Object.fromEntries(versions)
      });

      if (!result.success && 'conflict' in result && result.conflict) {
        conflict = result.conflict;
        conflictOpen = true;
        return;
      }
      if (!result.success) throw new Error(result.error || m.toast_save_items_failed());
      // New rows take their places among the saved ones
      if (itemsToSave.some((item) => !isSaved(item.id))) {
        await reorderGlobalItems({
          globalSlug: global.slug,
          items: localItems.map((item) => ({ id: item.id, parent_id: null })),
          locale: locale ?? undefined
        });
      }
      toast.success(m.toast_all_items_saved());
      await refreshAll();
      pending.clear();
      versions.clear();
      moved = null;
      unsaved = 0;
    } catch (error) {
      console.error('Error saving items:', error);
      toast.error(m.toast_save_items_failed());
    }
  }

  async function overwriteConflict() {
    conflictSaving = true;
    try {
      await saveAllItems(true);
    } finally {
      conflictSaving = false;
      conflictOpen = false;
    }
  }

  async function discardForConflict() {
    await refreshAll();
    pending.clear();
    versions.clear();
    moved = null;
    unsaved = 0;
    conflictOpen = false;
  }
</script>

<SaveConflictDialog
  bind:open={conflictOpen}
  {conflict}
  isLoading={conflictSaving}
  onOverwrite={overwriteConflict}
  onDiscard={discardForConflict}
/>

{#if localItems.length === 0}
  <GlobalEmpty {global} {canCreate} onAdd={addItem} />
{:else}
  <div class="relative">
    <NestedList
      data={localItems}
      showSelection={canDelete}
      onDataChange={handleDataChange}
      onRemove={canDelete ? handleRemoveItem : undefined}
      onBulkDelete={canDelete ? handleBulkDelete : undefined}
    >
      {#snippet children({
        node,
        handleDelete,
        dragHandleAttributes,
        showSelection = false,
        isSelected = false,
        onSelectNode
      }: {
        node: FlatItem;
        handleDelete: (id: string) => void;
        dragHandleAttributes: Record<string, any>;
        showSelection?: boolean;
        isSelected?: boolean;
        onSelectNode?: (checked: boolean) => void;
      })}
        {const item = $derived(node)}
        {const actualIndex = $derived(localItems.findIndex((i) => i.id === item.id))}

        <DraggableCard
          title={getDisplayTitle(item, global)}
          badges={relationBadges(item, global.fields)}
          open={fold.isOpen(item.id)}
          onToggle={() => fold.toggle(item.id)}
          onRemove={canDelete ? () => handleDelete(item.id) : undefined}
          showRemove={canDelete}
          dragAttributes={dragHandleAttributes}
          {showSelection}
          {isSelected}
          {onSelectNode}
          tags={localItems[actualIndex]?.tags || []}
          featured={item.featured || false}
          status={statusToggleEnabled ? localItems[actualIndex]?.status : undefined}
          {statusOptions}
          onStatusToggle={statusToggleEnabled && canUpdate
            ? (next) => handleStatusToggle(item.id, next)
            : undefined}
        >
          {#snippet children()}
            {#each formFields as { key, field } (key)}
              <FieldRenderer
                {field}
                value={localItems[actualIndex]?.[key]}
                fieldKey={key}
                titleValue={getTitleValue(localItems[actualIndex], key)}
                currentItemId={item.id}
                entityType="global_{global.slug}"
                readonly={!canUpdate}
                onChange={(value) => handleFieldChange(item.id, key, value)}
              />
            {/each}
          {/snippet}
        </DraggableCard>
      {/snippet}
    </NestedList>
  </div>
{/if}
