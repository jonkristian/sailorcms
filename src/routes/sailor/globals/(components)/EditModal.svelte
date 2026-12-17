<script lang="ts">
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import ArrayField from 'sailorcms/components/sailor/fields/ArrayField.svelte';
  import FieldRenderer from 'sailorcms/components/sailor/fields/FieldRenderer.svelte';
  import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle
  } from 'sailorcms/components/ui/dialog/index.js';
  import { toast, toastResult } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { refreshAll } from '$app/navigation';
  import { saveGlobal } from '../data.remote.js';
  import SaveConflictDialog from 'sailorcms/components/sailor/dialogs/SaveConflictDialog.svelte';
  import type { SaveConflict } from 'sailorcms/core/content/save';

  const {
    global,
    formData,
    isOpen,
    isNewItem,
    editingItem,
    locale,
    onClose,
    onFormDataChange
  }: {
    global: any;
    formData: Record<string, any>;
    isOpen: boolean;
    isNewItem: boolean;
    editingItem: any;
    locale?: string;
    onClose: () => void;
    onFormDataChange?: (key: string, value: any) => void;
  } = $props();

  let saving = $state(false);
  // A save refused because someone else saved the item after it was opened
  let conflict = $state<SaveConflict | null>(null);
  let conflictOpen = $state(false);

  function handleSubmit(event: Event) {
    event.preventDefault();
    void submit();
  }

  // `overwrite` saves over someone else's save
  async function submit(overwrite = false) {
    saving = true;

    try {
      const result = await saveGlobal({
        globalSlug: global.slug,
        itemId: editingItem?.id,
        data: formData,
        locale,
        expected: overwrite || isNewItem ? null : (editingItem?.updated_at ?? null)
      });

      if (!result.success && 'conflict' in result && result.conflict) {
        conflict = result.conflict;
        conflictOpen = true;
        return;
      }
      if (
        toastResult(
          result,
          isNewItem ? m.toast_item_created : m.toast_item_saved,
          m.toast_save_item_failed
        )
      ) {
        // Manual invalidation needed because we use "unchecked" command mode
        await refreshAll();
        onClose();
      }
    } catch (error) {
      toast.error(m.toast_save_item_failed());
    } finally {
      saving = false;
    }
  }

  // Generate form fields based on global definition (exclude hidden fields)
  const getFormFields = (global: any) => {
    return Object.entries(global.fields)
      .filter(([key, field]: [string, any]) => !field.hidden)
      .map(([key, field]: [string, any]) => ({ key, field }));
  };

  let formFields = $derived(getFormFields(global));

  // Handle array field changes
  function handleArrayFieldChange(fieldKey: string, items: any[]) {
    if (onFormDataChange) {
      onFormDataChange(fieldKey, items);
    }
  }

  // Handle field changes
  function handleFieldChange(fieldKey: string, value: any) {
    if (onFormDataChange) {
      onFormDataChange(fieldKey, value);
    }
  }

  // Handle dialog close events
  function handleOpenChange(open: boolean) {
    if (!open) {
      onClose();
    }
  }

  // Get title value for slug generation
  function getTitleValue(fieldKey: string) {
    // Check if this is a slug field and if there's a title field
    if (fieldKey === 'slug' && formData.title) {
      return formData.title;
    }
    return null;
  }
</script>

<Dialog open={isOpen} onOpenChange={handleOpenChange}>
  <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
    <DialogHeader>
      <DialogTitle>
        {isNewItem
          ? m.global_modal_add_title({ label: global.name.singular })
          : m.global_modal_edit_title({ label: global.name.singular })}
      </DialogTitle>
    </DialogHeader>
    <form onsubmit={handleSubmit} class="flex flex-col gap-6">
      {#each formFields as { key, field }}
        <div class="flex flex-col gap-2">
          {#if field.type === 'array'}
            <label for={key} class="text-sm font-semibold">{field.label}</label>
            <ArrayField
              items={formData[key] || []}
              itemSchema={field.items?.properties || {}}
              onChange={(items) => handleArrayFieldChange(key, items)}
            />
          {:else}
            <FieldRenderer
              {field}
              value={formData[key]}
              fieldKey={key}
              titleValue={getTitleValue(key)}
              currentItemId={editingItem?.id}
              entityType="global_{global.slug}"
              onChange={(value) => handleFieldChange(key, value)}
            />
          {/if}
        </div>
      {/each}

      <DialogFooter>
        <Button type="button" variant="outline" onclick={onClose}>{m.global_cancel()}</Button>
        <Button type="submit" disabled={saving}>
          {#if saving}<WakeLoader
              label={isNewItem ? m.global_modal_create() : m.global_modal_save()}
            />{/if}
          {isNewItem ? m.global_modal_create() : m.global_modal_save()}
        </Button>
      </DialogFooter>
    </form>
  </DialogContent>
</Dialog>

<SaveConflictDialog
  bind:open={conflictOpen}
  {conflict}
  isLoading={saving}
  onOverwrite={async () => {
    await submit(true);
    conflictOpen = false;
  }}
  onDiscard={async () => {
    conflictOpen = false;
    await refreshAll();
    onClose();
  }}
/>
