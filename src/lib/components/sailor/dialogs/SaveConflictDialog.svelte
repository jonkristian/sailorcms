<script lang="ts">
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { formatRelativeTime } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { m } from '$sailor/i18n';
  import type { SaveConflict } from 'sailorcms/core/content/save';

  /**
   * A save refused because someone else saved after the editor opened the item.
   * The editor can look at what changed, drop their own edits, or save over it.
   */
  let {
    open = $bindable(false),
    conflict,
    isLoading = false,
    onOverwrite,
    onDiscard,
    onShowChanges
  }: {
    open?: boolean;
    conflict: SaveConflict | null;
    isLoading?: boolean;
    onOverwrite: () => void | Promise<void>;
    onDiscard: () => void | Promise<void>;
    /** Left out when the item keeps no revisions. */
    onShowChanges?: () => void | Promise<void>;
  } = $props();

  const when = $derived(conflict ? formatRelativeTime(conflict.at, getUserLocale()) : '');
  const title = $derived(
    conflict?.byName
      ? m.save_conflict_title({ who: conflict.byName, when })
      : m.save_conflict_title_unknown({ when })
  );

  function setOpen(next: boolean) {
    if (next || !isLoading) open = next;
  }
</script>

<Dialog.Root bind:open={() => open, setOpen}>
  <Dialog.Content>
    <Dialog.Header>
      <div class="flex items-center gap-3">
        <span
          class="bg-destructive/10 text-destructive flex size-10 shrink-0 items-center justify-center rounded-full"
        >
          <TriangleAlert class="size-5" />
        </span>
        <div class="flex flex-col gap-1">
          <Dialog.Title class="text-left">{title}</Dialog.Title>
          <Dialog.Description class="text-left">{m.save_conflict_body()}</Dialog.Description>
        </div>
      </div>
    </Dialog.Header>

    <Dialog.Footer>
      {#if onShowChanges}
        <Button variant="outline" onclick={() => onShowChanges()} disabled={isLoading}>
          {m.save_conflict_show_changes()}
        </Button>
      {/if}
      <Button variant="outline" onclick={() => onDiscard()} disabled={isLoading}>
        {m.save_conflict_discard()}
      </Button>
      <Button variant="destructive" onclick={() => onOverwrite()} disabled={isLoading}>
        {#if isLoading}<WakeLoader label={m.save_conflict_overwrite()} />{/if}
        {m.save_conflict_overwrite()}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
