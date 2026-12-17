<script lang="ts">
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { onMount, untrack } from 'svelte';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { formatFileSize, type FileType } from 'sailorcms/core/files/file';
  import Save from '@lucide/svelte/icons/save';
  import Copy from '@lucide/svelte/icons/copy';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import CopyPlus from '@lucide/svelte/icons/copy-plus';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import { getFileTypeLabel } from 'sailorcms/core/ui/file-type-badge';
  import ImageEditor from 'sailorcms/components/sailor/files/ImageEditor.svelte';
  import { ImageEditState } from 'sailorcms/components/sailor/files/image-edit-state.svelte';
  import { isEditableImage, parseImageEdits } from 'sailorcms/core/files/image-edits';
  import FileMetaFields from 'sailorcms/components/sailor/files/FileMetaFields.svelte';
  import { toast } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { editImage, getFileTags, updateFile } from 'sailorcms/remote/files.remote.js';

  // Props
  let {
    open = $bindable(),
    file = null,
    onClose = () => {},
    onSave = async () => {}
  }: {
    open?: boolean;
    file?: FileType | null;
    onClose?: () => void;
    onSave?: () => Promise<void>;
  } = $props();

  // The dialog is mounted per file, so edits start from what it has stored.
  const imageEdit = untrack(() =>
    file && isEditableImage(file.mime_type) ? new ImageEditState(parseImageEdits(file.edits)) : null
  );

  let altText = $state(untrack(() => file?.alt || ''));
  let title = $state(untrack(() => file?.title || ''));
  let description = $state(untrack(() => file?.description || ''));

  let fileTags: { id: string; name: string }[] = $state([]);
  let saving = $state(false);
  let loadingTags = $state(false);

  onMount(() => {
    if (file) loadFileTags();
  });

  async function loadFileTags() {
    if (!file) return;

    try {
      loadingTags = true;
      const result = await getFileTags({ fileId: file.id });
      if (result.success) {
        fileTags = result.tags || [];
      }
    } catch (error) {
      console.error('Failed to load tags:', error);
    } finally {
      loadingTags = false;
    }
  }

  function formUpdates() {
    return {
      updates: {
        alt: altText,
        title: title || undefined,
        description: description || undefined
      },
      tags: fileTags.map((tag) => tag.name)
    };
  }

  /** Image edits first: if rendering fails, nothing else is half-saved. */
  async function saveImageEdits(asCopy: boolean): Promise<string | null> {
    if (!file || !imageEdit) return null;
    const result = await editImage({ fileId: file.id, edits: imageEdit.edits, asCopy });
    if (!result.success || !result.file) {
      toast.error(m.image_editor_save_failed({ error: result.error ?? '' }));
      return null;
    }
    return result.file.id;
  }

  async function handleSaveCopy() {
    if (!file || !imageEdit || saving) return;
    try {
      saving = true;
      const copyId = await saveImageEdits(true);
      if (!copyId) return;
      // The form describes the copy; the original keeps its own details.
      const result = await updateFile({ fileId: copyId, ...formUpdates() });
      if (!result.success) throw new Error(result.error);
      await onSave();
      toast.success(m.image_editor_copy_saved());
      onClose();
    } catch (error) {
      console.error('Failed to save copy:', error);
      toast.error(m.toast_file_update_failed());
    } finally {
      saving = false;
    }
  }

  async function handleSave() {
    if (!file || saving) return;

    try {
      saving = true;

      if (imageEdit?.dirty && !(await saveImageEdits(false))) return;

      const result = await updateFile({ fileId: file.id, ...formUpdates() });

      if (!result.success) {
        throw new Error(result.error);
      }

      await onSave();

      toast.success(m.toast_file_updated());
      onClose();
    } catch (error) {
      console.error('Failed to save file:', error);
      toast.error(m.toast_file_update_failed());
    } finally {
      saving = false;
    }
  }

  const heading = $derived(
    file?.title ||
      file?.name ||
      (file ? getFileTypeLabel(file.mime_type) : m.media_edit_default_title())
  );

  async function copyName() {
    if (!file) return;
    try {
      await navigator.clipboard.writeText(file.name);
      toast.success(m.toast_filename_copied());
    } catch {
      toast.error(m.toast_filename_copy_failed());
    }
  }

  function handleClose() {
    if (saving) return;
    open = false;
    onClose();
  }
</script>

<Dialog.Root bind:open onOpenChange={(newOpen) => !newOpen && handleClose()}>
  <Dialog.Content
    class={[
      'max-h-[90vh] overflow-x-hidden overflow-y-auto',
      imageEdit ? 'sm:max-w-5xl' : 'sm:max-w-3xl'
    ]}
  >
    <Dialog.Header class="min-w-0">
      <Dialog.Title class="truncate" title={heading}>{heading}</Dialog.Title>
      {#if file}
        <div class="text-muted-foreground flex items-center gap-1 text-xs">
          <span>{getFileTypeLabel(file.mime_type)}, {formatFileSize(file.size)}</span>
          {#if file.edits}
            <span class="bg-muted rounded px-2 py-0.5 text-xs font-medium">
              {m.image_editor_edited()}
            </span>
          {/if}
          <IconAction icon={Copy} label={m.media_edit_copy_filename_title()} onclick={copyName} />
          <IconAction
            icon={ExternalLink}
            label={m.media_edit_view_original()}
            onclick={() => window.open(file.url, '_blank', 'noopener')}
          />
        </div>
      {/if}
    </Dialog.Header>

    {#if file}
      <div
        class={imageEdit
          ? 'grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_18rem]'
          : 'flex flex-col gap-6'}
      >
        {#if imageEdit}
          <ImageEditor
            editor={imageEdit}
            src={file.original_url || file.url}
            alt={file.alt || file.name}
            disabled={saving}
          />
        {:else if file.mime_type?.startsWith('image/')}
          <!-- Large Preview for Images -->
          <div
            class="bg-muted/40 flex max-h-96 items-center justify-center overflow-hidden rounded-lg border dark:bg-zinc-100"
          >
            <img
              src={file.url}
              alt={file.alt || file.name}
              width={file.width ?? undefined}
              height={file.height ?? undefined}
              class="max-h-96 w-auto max-w-full object-contain"
            />
          </div>
        {/if}

        <FileMetaFields
          bind:alt={altText}
          bind:title
          bind:description
          bind:tags={fileTags}
          image={!!file.mime_type?.startsWith('image/')}
          disabled={saving || loadingTags}
        />
      </div>
    {/if}

    <Dialog.Footer>
      <Button variant="outline" onclick={handleClose} disabled={saving}>{m.common_cancel()}</Button>
      {#if imageEdit}
        <Button variant="outline" onclick={handleSaveCopy} disabled={saving || !imageEdit.dirty}>
          <CopyPlus />
          {m.image_editor_save_copy()}
        </Button>
      {/if}
      <Button onclick={handleSave} disabled={saving || !file}>
        {#if saving}
          <WakeLoader label={m.media_edit_save()} />
        {:else}
          <Save />
        {/if}
        {m.media_edit_save()}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
