<script lang="ts">
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { m } from '$sailor/i18n';
  import type { Snippet } from 'svelte';

  /**
   * Asks before doing something. Destructive ones get the warning mark and a
   * red confirm button; the rest a plain one. Closing it any way (Cancel, Esc,
   * outside click) calls `onCancel` once; it can't be closed while busy.
   */
  let {
    open = $bindable(false),
    title,
    description,
    body,
    confirmLabel = m.common_confirm(),
    destructive = false,
    isLoading = false,
    onConfirm,
    onCancel = () => {},
    children
  }: {
    open?: boolean;
    title: string;
    /** A line under the title. */
    description?: string;
    /** The question or consequence, in the body. */
    body?: string;
    confirmLabel?: string;
    destructive?: boolean;
    isLoading?: boolean;
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
    /** Extra content under the body, e.g. a field the action needs. */
    children?: Snippet;
  } = $props();

  // Every way of closing (Cancel, Esc, outside click, X) comes through here
  function setOpen(next: boolean) {
    if (next) return (open = true);
    if (isLoading) return;
    open = false;
    onCancel();
  }
</script>

<Dialog.Root bind:open={() => open, setOpen}>
  <Dialog.Content>
    <Dialog.Header>
      <div class="flex items-center gap-3">
        {#if destructive}
          <span
            class="bg-destructive/10 text-destructive flex size-10 shrink-0 items-center justify-center rounded-full"
          >
            <TriangleAlert class="size-5" />
          </span>
        {/if}
        <div class="flex flex-col gap-1">
          <Dialog.Title class="text-left">{title}</Dialog.Title>
          {#if description}
            <Dialog.Description class="text-left">{description}</Dialog.Description>
          {/if}
        </div>
      </div>
    </Dialog.Header>

    {#if body || children}
      <div class="flex flex-col gap-4 text-sm">
        {#if body}<p>{body}</p>{/if}
        {@render children?.()}
      </div>
    {/if}

    <Dialog.Footer>
      <Button variant="outline" onclick={() => setOpen(false)} disabled={isLoading}>
        {m.common_cancel()}
      </Button>
      <Button
        variant={destructive ? 'destructive' : 'default'}
        onclick={() => onConfirm()}
        disabled={isLoading}
      >
        {#if isLoading}<WakeLoader label={confirmLabel} />{/if}
        {confirmLabel}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
