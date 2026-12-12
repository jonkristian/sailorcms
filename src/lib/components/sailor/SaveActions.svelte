<script lang="ts">
  import Save from '@lucide/svelte/icons/save';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { m } from '$sailor/i18n';
  import { onMount } from 'svelte';
  import { provideShortcuts } from 'sailorcms/core/ui/shortcuts.svelte';
  import WakeLoader from './harbour/WakeLoader.svelte';
  import Kbd from './Kbd.svelte';
  import { keyLabel } from 'sailorcms/core/ui/keys';
  import FloatingBar from './FloatingBar.svelte';
  import { barButton } from './floating-bar';

  /**
   * The save buttons for an editor, with Ctrl+S (Cmd+S). Given a `status`, it offers the
   * publishing pair: Save draft and Publish, or Unpublish and Update once published.
   * Without one, it's a single Save. While there are changes and the buttons have scrolled
   * out of view, the same buttons float at the bottom of the window.
   */
  let {
    onSave,
    submitting = false,
    status,
    isNew = false,
    unsaved = 0,
    hints = false
  }: {
    /** Save; `next` is the status to save with, when a button changes it. */
    onSave: (next?: string) => void;
    submitting?: boolean;
    /** The item's status, when the editor offers publishing. */
    status?: string | null;
    isNew?: boolean;
    /** How many changes aren't saved yet. */
    unsaved?: number;
    /** Show the shortcut on the button, as power editing does. */
    hints?: boolean;
  } = $props();

  type Action = { label: string; next?: string; primary: boolean; keys?: boolean };

  const published = $derived(status === 'published');
  const buttons = $derived<Action[]>(
    status == null
      ? [{ label: isNew ? m.common_create() : m.common_save(), primary: true, keys: true }]
      : published
        ? [
            { label: m.save_unpublish(), next: 'draft', primary: false },
            { label: m.save_update(), primary: true, keys: true }
          ]
        : [
            {
              label: status === 'draft' ? m.save_draft() : m.common_save(),
              primary: false,
              keys: true
            },
            { label: m.save_publish(), next: 'published', primary: true }
          ]
  );

  // The button last pressed shows the loader while saving
  let pressed = $state<Action | null>(null);

  function run(action: Action) {
    if (submitting) return;
    pressed = action;
    onSave(action.next);
  }

  // Whether the buttons in the header are on screen; if not, changes bring up the bar
  let inView = $state(true);
  function watch(node: HTMLElement) {
    const observer = new IntersectionObserver(([entry]) => (inView = entry.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }
  const unsavedLabel = $derived(
    unsaved === 1 ? m.save_unsaved_one() : m.save_unsaved_many({ count: unsaved })
  );

  onMount(() =>
    provideShortcuts('save', () => ({
      title: m.shortcuts_page(),
      shortcuts: [{ keys: ['Ctrl S'], label: m.shortcuts_key_save() }]
    }))
  );

  // Ctrl+S saves without changing the status
  function shortcut(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 's') return;
    e.preventDefault();
    const keep = buttons.find((b) => b.keys);
    if (keep) run(keep);
  }
</script>

<svelte:window onkeydown={shortcut} />

<div class="flex items-center gap-2" {@attach watch}>
  {#if unsaved > 0}
    <span
      class="text-muted-foreground text-hint flex items-center gap-2 pr-1 whitespace-nowrap"
      aria-live="polite"
    >
      <span class="bg-primary size-2 rounded-full" aria-hidden="true"></span>
      {unsavedLabel}
    </span>
  {/if}
  {#each buttons as action (action.label)}
    {@const busy = submitting && pressed?.label === action.label}
    <Button
      size="lg"
      variant={action.primary ? 'default' : 'outline'}
      class="px-4 font-semibold"
      disabled={submitting}
      aria-keyshortcuts={action.keys ? 'Control+S Meta+S' : undefined}
      title={action.keys ? `${action.label} (${keyLabel('Ctrl S')})` : undefined}
      onclick={() => run(action)}
    >
      {#if busy}
        <WakeLoader class="size-4" label={action.label} />
      {:else if status == null}
        <Save />
      {/if}
      {action.label}
      {#if hints && action.keys}
        <Kbd
          keys="Ctrl S"
          class={action.primary
            ? 'bg-primary-foreground/15 border-primary-foreground/30 text-primary-foreground'
            : ''}
        />
      {/if}
    </Button>
  {/each}
</div>

{#if !inView && (unsaved > 0 || submitting)}
  <FloatingBar label={unsavedLabel} role="status">
    <span class="pr-3 text-sm font-semibold whitespace-nowrap">{unsavedLabel}</span>
    {#each buttons as action (action.label)}
      <button
        type="button"
        class={barButton(action.primary ? 'primary' : 'plain')}
        disabled={submitting}
        onclick={() => run(action)}
      >
        {#if submitting && pressed?.label === action.label}
          <WakeLoader label={action.label} />
        {/if}
        {action.label}
      </button>
    {/each}
  </FloatingBar>
{/if}
