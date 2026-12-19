<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import Check from '@lucide/svelte/icons/check';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import { m } from '$sailor/i18n';
  import WakeLoader from './harbour/WakeLoader.svelte';
  import IconAction from './editor/IconAction.svelte';
  import type { UploadTracker } from './files/upload-tracker.svelte';

  /**
   * Upload progress, in a card at the bottom of the screen: each file and how it went.
   * With `altHref`, it points to where the new images get their alt text.
   */
  let { tracker, altHref }: { tracker: UploadTracker; altHref?: string } = $props();

  const total = $derived(tracker.entries.length);
  const done = $derived(tracker.entries.filter((entry) => entry.status === 'done').length);
  const failed = $derived(tracker.entries.filter((entry) => entry.status === 'error').length);
  const finished = $derived(done + failed === total);
  const needAlt = $derived(
    tracker.entries.filter((entry) => entry.image && entry.status === 'done').length
  );
</script>

{#if tracker.open && total}
  <div
    class="bg-card ring-border fixed bottom-6 left-6 z-[60] flex w-80 max-w-[calc(100vw-3rem)] flex-col gap-3 rounded-xl p-4 shadow-2xl ring-1 md:left-24"
    role="status"
    aria-live="polite"
  >
    <div class="flex items-center gap-2 font-semibold">
      {#if !finished}
        <WakeLoader
          class="text-primary-ink size-5"
          label={m.upload_status_uploading({ current: Math.min(done + failed + 1, total), total })}
        />
        {m.upload_status_uploading({ current: Math.min(done + failed + 1, total), total })}
      {:else if failed}
        <CircleAlert class="text-destructive size-5" />
        {m.upload_status_done({ count: done, total })}
      {:else}
        <CircleCheck class="text-success size-5" />
        {m.upload_status_done({ count: done, total })}
      {/if}
      <span class="ml-auto">
        <IconAction icon={X} label={m.common_close()} onclick={() => tracker.close()} />
      </span>
    </div>
    <ul class="flex max-h-48 flex-col gap-2 overflow-y-auto text-sm">
      {#each tracker.entries as entry (entry.name)}
        <li class="flex flex-col">
          <span class="flex items-center gap-2">
            <span class="min-w-0 flex-1 truncate">{entry.name}</span>
            {#if entry.status === 'done'}
              <Check class="text-success size-3.5" />
            {:else if entry.status === 'error'}
              <CircleAlert class="text-destructive size-3.5" />
            {:else}
              <span class="text-muted-foreground text-xs">
                {entry.status === 'uploading' ? m.upload_status_busy() : m.upload_status_waiting()}
              </span>
            {/if}
          </span>
          {#if entry.error}
            <span class="text-destructive text-xs break-words">{entry.error}</span>
          {/if}
        </li>
      {/each}
    </ul>
    {#if finished && needAlt && altHref}
      <p class="text-muted-foreground text-hint">
        {m.upload_needs_alt({ count: needAlt })}
        <a href={altHref} class="text-primary-ink font-semibold" onclick={() => tracker.close()}>
          {m.upload_describe()}
        </a>
      </p>
    {/if}
  </div>
{/if}
