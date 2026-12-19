<script lang="ts">
  import EmptyState from '../EmptyState.svelte';
  import FileTile from 'sailorcms/components/sailor/files/FileTile.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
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
    <Button variant="link" href="/sailor/media" class="px-0 font-semibold"
      >{m.dashboard_media_library()}</Button
    >
  {/snippet}
  {#if files.length}
    <div class="grid grid-cols-3 gap-2">
      {#each files as file (file.id)}
        {const isImage = $derived(file.mime_type.startsWith('image/'))}
        <button
          type="button"
          onclick={() => open(file)}
          class="bg-secondary hover:ring-primary relative aspect-square overflow-hidden rounded-lg ring-1 ring-transparent hover:ring-2"
          aria-label={file.title || file.name}
        >
          <FileTile {file} class="rounded-none">
            {#if isImage && !file.alt}
              <span
                class="bg-background text-warning absolute bottom-2 left-2 rounded px-2 py-0.5 text-xs font-semibold"
              >
                {m.dashboard_no_alt()}
              </span>
            {/if}
          </FileTile>
        </button>
      {/each}
    </div>
  {:else}
    <EmptyState inline text={m.dashboard_media_empty()} />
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
