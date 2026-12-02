<script lang="ts">
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import FileIcon from '@lucide/svelte/icons/file';
  import { type FileType } from 'sailorcms/core/files/file';
  import MediaEditModal from 'sailorcms/components/sailor/MediaEditModal.svelte';
  import { refreshAll } from '$app/navigation';
  import { m } from '$sailor/i18n';
  import DashboardSection from './DashboardSection.svelte';

  /** The latest uploads; clicking one opens the media library's edit modal, flagging missing alt text. */
  let { files = [] }: { files: FileType[] } = $props();

  let editingFile = $state<FileType | null>(null);
  let editOpen = $state(false);

  function open(file: FileType) {
    editingFile = file;
    editOpen = true;
  }
</script>

<DashboardSection title={m.dashboard_uploads_title()}>
  {#snippet aside()}
    <Button variant="link" href="/sailor/media" class="px-0 font-semibold">{m.dashboard_media_library()}</Button>
  {/snippet}
  {#if files.length}
    <div class="grid grid-cols-3 gap-2">
      {#each files as file (file.id)}
        {@const isImage = file.mime_type.startsWith('image/')}
        <button
          type="button"
          onclick={() => open(file)}
          class="bg-secondary hover:ring-primary relative aspect-square overflow-hidden rounded-lg ring-1 ring-transparent hover:ring-2"
          aria-label={file.title || file.name}
        >
          {#if isImage}
            <img src={file.url} alt="" class="size-full object-cover" loading="lazy" />
          {:else}
            <span class="text-muted-foreground flex size-full flex-col items-center justify-center gap-1 p-2">
              <FileIcon class="size-5" />
              <span class="w-full truncate text-[11px]">{file.name}</span>
            </span>
          {/if}
          {#if isImage && !file.alt}
            <span class="bg-card text-destructive absolute bottom-1 left-1 rounded px-1 text-[10px] font-semibold">
              {m.dashboard_no_alt()}
            </span>
          {/if}
        </button>
      {/each}
    </div>
  {:else}
    <p class="text-muted-foreground text-sm">{m.dashboard_media_empty()}</p>
  {/if}
</DashboardSection>

{#if editOpen && editingFile}
  <MediaEditModal
    bind:open={editOpen}
    file={editingFile}
    onSave={async () => {
      await refreshAll();
      editOpen = false;
    }}
  />
{/if}
