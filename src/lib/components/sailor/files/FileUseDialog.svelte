<script lang="ts">
  import { untrack } from 'svelte';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import { Textarea } from 'sailorcms/components/ui/textarea/index.js';
  import ImageEditor from 'sailorcms/components/sailor/files/ImageEditor.svelte';
  import { ImageEditState } from 'sailorcms/components/sailor/files/image-edit-state.svelte';
  import { isEditableImage } from 'sailorcms/core/files/image-edits';
  import {
    cropFits,
    type CropOption,
    type FileUse,
    type UsageCrop
  } from 'sailorcms/core/files/file-use';
  import { m } from '$sailor/i18n';

  /**
   * One use's own settings, for a picked file in a file field: a crop (when
   * the field takes one) and alt text. They change this use only, never the
   * file. Mounted per use, so it starts from what the use has.
   */
  let {
    file,
    use,
    crop: option,
    onSave,
    onClose
  }: {
    file: {
      name?: string | null;
      title?: string | null;
      url?: string | null;
      mime_type?: string | null;
      alt?: string | null;
    };
    use: FileUse;
    /** The field's crop option; null when it takes no crop. */
    crop: CropOption | null;
    onSave: (settings: { crop: UsageCrop | null; alt_override: string | null }) => void;
    onClose: () => void;
  } = $props();

  const croppable = $derived(!!option && !!file.url && isEditableImage(file.mime_type));
  const stale = $derived(!!use.crop && !cropFits(use.crop, option));
  const editor = untrack(() => {
    const state = new ImageEditState({ crop: use.crop ?? undefined });
    state.tool = 'crop';
    return state;
  });
  let alt = $state(untrack(() => use.alt_override ?? ''));
  const uid = $props.id();
  let open = $state(true);

  function close() {
    open = false;
    onClose();
  }

  // The layout crops the whole image itself; the lock stays for the next drag
  function useWholeImage() {
    editor.reset();
    if (option?.aspectRatio) editor.aspect = option.aspectRatio;
  }

  function save() {
    const rect = croppable ? editor.edits.crop : undefined;
    onSave({
      crop: rect
        ? { ...rect, ...(option?.aspectRatio ? { ratio: option.aspectRatio } : {}) }
        : null,
      alt_override: alt.trim() || null
    });
    close();
  }
</script>

<Dialog.Root bind:open onOpenChange={(next) => !next && close()}>
  <Dialog.Content
    class={['max-h-[90vh] overflow-y-auto', croppable ? 'sm:max-w-4xl' : 'sm:max-w-lg']}
  >
    <Dialog.Header class="min-w-0">
      <Dialog.Title class="truncate">{file.title || file.name}</Dialog.Title>
      <Dialog.Description>{m.file_use_description()}</Dialog.Description>
    </Dialog.Header>

    {#if croppable && file.url}
      <div class="flex flex-col gap-2">
        {#if stale}
          <p class="text-warning text-hint">{m.file_use_crop_stale()}</p>
        {/if}
        <ImageEditor
          {editor}
          src={file.url}
          alt={file.alt || file.name || ''}
          tools="crop"
          lockAspect={option?.aspectRatio ?? null}
        />
      </div>
    {/if}

    <div class="flex flex-col gap-2">
      <Label for="{uid}-alt">{m.media_edit_alt_text()}</Label>
      <Textarea
        id="{uid}-alt"
        bind:value={alt}
        placeholder={file.alt || m.media_edit_alt_placeholder()}
        class="min-h-20 resize-none"
        aria-describedby="{uid}-alt-hint"
      />
      <p id="{uid}-alt-hint" class="text-muted-foreground text-hint">
        {m.file_use_alt_hint()}
      </p>
    </div>

    <Dialog.Footer>
      {#if croppable}
        <Button
          variant="ghost"
          class="sm:mr-auto"
          onclick={useWholeImage}
          disabled={!editor.edits.crop}
        >
          {m.file_use_whole_image()}
        </Button>
      {/if}
      <Button variant="outline" onclick={close}>{m.common_cancel()}</Button>
      <Button onclick={save}>{m.file_use_apply()}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
