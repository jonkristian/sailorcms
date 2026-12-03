<script lang="ts">
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import NestedList from 'sailorcms/components/sailor/dnd/NestedList.svelte';
  import type { FlatItem, RowMoves } from 'sailorcms/components/sailor/dnd/types.ts';
  import ArrayFieldModal from './ArrayFieldModal.svelte';
  import DraggableCard from 'sailorcms/components/sailor/DraggableCard.svelte';
  import { Plus } from '@lucide/svelte';
  import { m } from '$sailor/i18n';

  const {
    label,
    items = [],
    itemSchema,
    onChange,
    required = false,
    nestable = false
  }: {
    label?: string;
    items: any[];
    itemSchema: Record<string, any>;
    onChange: (items: any[]) => void;
    required?: boolean;
    nestable?: boolean;
  } = $props();

  let modalOpen = $state(false);
  let editingItem: any = $state(null);
  let editingIndex = $state(-1);

  /** A new row: an id, plus each field's template default (switches start off, lists empty). */
  function addItem() {
    const newItem: Record<string, any> = { id: crypto.randomUUID() };
    for (const [key, field] of Object.entries(itemSchema) as [string, any][]) {
      if (field.default !== undefined) newItem[key] = structuredClone(field.default);
      else if (field.type === 'boolean') newItem[key] = false;
      else if (field.type === 'array' || field.type === 'tags') newItem[key] = [];
    }
    onChange([...(items || []), newItem]);
  }

  // The display fallback walks the item's own string values, skipping ids,
  // foreign keys and system fields so a new row isn't labelled with a UUID
  const SKIP_DISPLAY_KEYS = new Set(['id', 'sort', 'created_at', 'updated_at', 'status', 'locale']);
  const isSystemKey = (k: string) => SKIP_DISPLAY_KEYS.has(k) || k.endsWith('_id');

  const flatData: FlatItem[] = $derived(
    (items || []).map((item: any, index: number) => {
      const displayName =
        item.title ||
        item.name ||
        item.label ||
        item.heading ||
        item.text ||
        item.content ||
        item.description ||
        Object.entries(item ?? {})
          .filter(([k]) => !isSystemKey(k))
          .map(([, v]) => v)
          .find((val: any) => typeof val === 'string' && val.length > 0) ||
        m.array_item_fallback({ index: index + 1 });

      return {
        id: item.id || `item-${index}`,
        name: displayName,
        description: item.description,
        status: item.status || 'active',
        parent_id: nestable ? item.parent_id || null : null,
        ...item
      };
    })
  );

  // A drag hands back the rows in their new order (and, when nestable, their new parents).
  // Map them back to the items themselves, so the list's display fields don't leak in.
  function handleDataChange(updatedData: FlatItem[]) {
    const byNode = new Map(
      (items || []).map((item: any, index) => [item.id || `item-${index}`, item])
    );
    onChange(
      updatedData.map((node) => ({
        ...byNode.get(node.id),
        ...(nestable ? { parent_id: node.parent_id ?? null } : {})
      }))
    );
  }

  // Handle edit for drag and drop - open modal
  function handleEdit(node: any) {
    const index = items.findIndex(
      (item: any) => (item.id || `item-${items.indexOf(item)}`) === node.id
    );
    if (index !== -1) {
      editingItem = { ...items[index] };
      editingIndex = index;
      modalOpen = true;
    }
  }

  // Handle delete for drag and drop
  function handleDelete(nodeId: string) {
    const index = items.findIndex(
      (item: any) => (item.id || `item-${items.indexOf(item)}`) === nodeId
    );
    if (index !== -1) {
      const newItems = [...items];
      newItems.splice(index, 1);
      onChange(newItems);
    }
  }

  // Handle bulk delete for drag and drop
  function handleBulkDelete(nodeIds: string[]) {
    const newItems = items.filter(
      (item: any) => !nodeIds.includes(item.id || `item-${items.indexOf(item)}`)
    );
    onChange(newItems);
  }

  // Handle modal save
  function handleModalSave(updatedItem: any) {
    const newItems = [...items];
    newItems[editingIndex] = updatedItem;
    onChange(newItems);
  }

  // Handle modal close
  function handleModalClose() {
    modalOpen = false;
    editingItem = null;
    editingIndex = -1;
  }
</script>

<div class="flex flex-col gap-3">
  {#if items.length > 0}
    <NestedList
      data={flatData}
      {nestable}
      showSelection={true}
      onDataChange={handleDataChange}
      onRemove={handleDelete}
      onBulkDelete={handleBulkDelete}
    >
      {#snippet children({
        node,
        handleDelete,
        dragHandleAttributes,
        showSelection,
        isSelected,
        onSelectNode,
        tree,
        move,
        canMove
      }: RowMoves & {
        node: {
          id: string;
          name: string;
          description?: string;
          status?: string;
          [key: string]: any;
        };
        handleDelete: (nodeId: string) => void;
        dragHandleAttributes: {
          draggable: string;
          ondragstart: (e: DragEvent) => void;
          ondragend: (e: DragEvent) => void;
          style: string;
        };
        showSelection: boolean;
        isSelected: boolean;
        onSelectNode: (checked: boolean) => void;
        tree?: { indent: number; folded: boolean; onFold?: () => void };
      })}
        <DraggableCard
          title={node.name}
          subtitle={node.description}
          onEdit={() => handleEdit(node)}
          onRemove={() => handleDelete(node.id)}
          dragAttributes={dragHandleAttributes}
          {showSelection}
          {isSelected}
          {onSelectNode}
          {tree}
          {move}
          {canMove}
        />
      {/snippet}
    </NestedList>
  {/if}

  <Button type="button" variant="outline" size="sm" onclick={addItem}>
    <Plus class="h-4 w-4" />
    {m.array_add_item()}
  </Button>
</div>

{#if editingItem && editingIndex >= 0}
  <ArrayFieldModal
    isOpen={modalOpen}
    item={editingItem}
    {itemSchema}
    onSave={handleModalSave}
    onClose={handleModalClose}
    itemIndex={editingIndex}
  />
{/if}
