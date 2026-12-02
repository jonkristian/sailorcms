<script lang="ts">
  import { untrack } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import X from '@lucide/svelte/icons/x';
  import Crop from '@lucide/svelte/icons/crop';
  import Link from '@lucide/svelte/icons/link';
  import Replace from '@lucide/svelte/icons/replace';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import FileText from '@lucide/svelte/icons/file-text';
  import { m } from '$sailor/i18n';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import FileMetaFields from 'sailorcms/components/sailor/files/FileMetaFields.svelte';
  import { formatFileSize, type FileType } from 'sailorcms/core/files/file';
  import { isEditableImage } from 'sailorcms/core/files/image-edits';
  import { replaceFile } from 'sailorcms/core/files/upload';
  import { getFileTypeBadge } from 'sailorcms/core/ui/file-type-badge';
  import { toast } from 'sailorcms/core/ui/toast';
  import { useUnsavedChanges } from 'sailorcms/core/hooks/unsaved-changes.svelte';
  import { getFileUses, updateFile } from 'sailorcms/remote/files.remote.js';

  type Tag = { id: string; name: string };

  /**
   * One file's details beside the media library, edited in place: alt text, title,
   * description and tags wait for Save, shown while there are changes. Below them, where
   * the file is used, and the ways to copy, replace or delete it.
   */
  let {
    file,
    onClose,
    onEditImage,
    onDelete
  }: {
    file: FileType & { tags?: Tag[] };
    onClose: () => void;
    onEditImage: () => void;
    onDelete: () => void;
  } = $props();

  // Mounted per file, so the fields start from what it has stored
  const saved = $state(
    untrack(() => ({
      alt: file.alt ?? '',
      title: file.title ?? '',
      description: file.description ?? '',
      tags: (file.tags ?? []).map((tag) => tag.name).join('\n')
    }))
  );
  let alt = $state(saved.alt);
  let title = $state(saved.title);
  let description = $state(saved.description);
  let tags = $state<Tag[]>(untrack(() => file.tags ?? []));
  let saving = $state(false);
  let replacing = $state(false);

  const changed = $derived(
    alt !== saved.alt ||
      title !== saved.title ||
      description !== saved.description ||
      tags.map((tag) => tag.name).join('\n') !== saved.tags
  );
  useUnsavedChanges(() => changed);

  /** Whether there are changes still to save, for the page to ask before switching files. */
  export function isDirty() {
    return changed;
  }

  const image = $derived(!!file.mime_type?.startsWith('image/'));
  const uses = $derived(getFileUses({ fileId: file.id }));

  async function save() {
    saving = true;
    try {
      const result = await updateFile({
        fileId: file.id,
        updates: { alt, title, description },
        tags: tags.map((tag) => tag.name)
      });
      if (!result.success) throw new Error(result.error);
      saved.alt = alt;
      saved.title = title;
      saved.description = description;
      saved.tags = tags.map((tag) => tag.name).join('\n');
      toast.success(m.toast_file_updated());
      await refreshAll();
    } catch {
      toast.error(m.toast_file_update_failed());
    } finally {
      saving = false;
    }
  }

  function cancel() {
    alt = saved.alt;
    title = saved.title;
    description = saved.description;
    tags = file.tags ?? [];
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(file.url, location.origin).href);
      toast.success(m.media_link_copied());
    } catch {
      toast.error(m.media_link_copy_failed());
    }
  }

  function pickReplacement() {
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = async () => {
      const next = input.files?.[0];
      if (!next) return;
      replacing = true;
      try {
        const result = await replaceFile(file.id, next);
        if (!result.success) throw new Error(result.error);
        toast.success(m.media_replaced());
        await refreshAll();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : m.toast_file_update_failed());
      } finally {
        replacing = false;
      }
    };
    input.click();
  }
</script>

<aside
  class="bg-card sticky top-(--header-height) flex h-[calc(100vh-var(--header-height))] w-80 shrink-0 flex-col gap-5 overflow-y-auto border-l p-5"
  aria-label={m.media_details()}
>
  <div class="flex items-start gap-2">
    <div class="min-w-0 flex-1">
      <h2 class="truncate font-bold" title={file.name}>{file.title || file.name}</h2>
      <p class="text-muted-foreground text-xs">
        {getFileTypeBadge(file.mime_type).label}, {formatFileSize(file.size ?? 0)}
      </p>
    </div>
    <IconAction icon={X} label={m.common_close()} onclick={onClose} />
  </div>

  <div
    class="bg-muted relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg"
  >
    {#if image}
      <img src={file.url} alt={file.alt || ''} class="size-full object-contain" />
      {#if isEditableImage(file.mime_type)}
        <Button
          variant="secondary"
          size="sm"
          class="bg-background/90 absolute right-2 bottom-2 font-semibold"
          onclick={onEditImage}
        >
          <Crop />{m.media_edit_image_button()}
        </Button>
      {/if}
    {:else if file.mime_type?.startsWith('video/')}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video src={file.url} controls class="size-full object-contain"></video>
    {:else}
      <FileText class="text-muted-foreground size-10" />
    {/if}
  </div>

  <FileMetaFields bind:alt bind:title bind:description bind:tags {image} disabled={saving} />

  {#if changed}
    <div class="flex justify-end gap-2">
      <Button variant="ghost" onclick={cancel} disabled={saving}>{m.common_cancel()}</Button>
      <Button class="font-semibold" onclick={save} disabled={saving}>
        {#if saving}<WakeLoader label={m.media_edit_save()} />{/if}
        {m.media_edit_save()}
      </Button>
    </div>
  {/if}

  <section class="flex flex-col gap-2 border-t pt-4">
    <h3 class="text-sm font-semibold">{m.media_used_in()}</h3>
    {#if uses.current === undefined}
      <WakeLoader label={m.media_used_in()} />
    {:else if uses.current.length}
      <ul class="flex flex-col gap-1">
        {#each uses.current as use (use.href)}
          <li>
            <a
              href={use.href}
              class="text-primary flex items-center gap-2 text-sm font-medium hover:underline"
            >
              <FileText class="size-3.5 shrink-0" /><span class="truncate">{use.title}</span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-muted-foreground text-sm">{m.media_used_nowhere()}</p>
    {/if}
  </section>

  <div class="flex flex-wrap gap-2 border-t pt-4">
    <Button variant="outline" size="sm" onclick={copyLink}><Link />{m.media_copy_link()}</Button>
    <Button variant="outline" size="sm" onclick={pickReplacement} disabled={replacing}>
      {#if replacing}<WakeLoader label={m.media_replace()} />{:else}<Replace />{/if}
      {m.media_replace()}
    </Button>
    <Button
      variant="ghost"
      size="sm"
      class="text-destructive hover:bg-destructive/10 hover:text-destructive ml-auto"
      onclick={onDelete}
    >
      <Trash2 />{m.common_delete()}
    </Button>
  </div>
</aside>
