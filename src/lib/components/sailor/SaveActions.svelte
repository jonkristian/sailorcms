<script lang="ts">
  import Save from '@lucide/svelte/icons/save';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import * as ButtonGroup from 'sailorcms/components/ui/button-group/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { m } from '$sailor/i18n';
  import { onMount } from 'svelte';
  import { provideShortcuts } from 'sailorcms/core/ui/shortcuts.svelte';
  import WakeLoader from './harbour/WakeLoader.svelte';
  import Kbd from './Kbd.svelte';
  import StatusDot from './StatusDot.svelte';
  import { keyLabel } from 'sailorcms/core/ui/keys';
  import FloatingBar from './FloatingBar.svelte';
  import { barButton } from './floating-bar';
  import { confirm } from 'sailorcms/core/ui/confirm.svelte';
  import { headerMainDark } from './header-buttons';

  /**
   * The save button for an editor, with Ctrl+S (Cmd+S): one split button. Without a
   * `status`, it's Save (or Create). Published, it's Update; otherwise Publish. The menu
   * beside it lists `statuses` by name to save as (the current one keeps it, like Ctrl+S),
   * and Discard while there are changes (with `onDiscard`).
   * While there are changes, a bar floats at the bottom of the window: the count, Discard
   * and the save that keeps the status.
   */
  let {
    onSave,
    submitting = false,
    status,
    statuses = [],
    isNew = false,
    unsaved = 0,
    hints = false,
    onDiscard
  }: {
    /** Save; `next` is the status to save with, when an action changes it. */
    onSave: (next?: string) => void;
    submitting?: boolean;
    /** The item's status, when the editor offers publishing. */
    status?: string | null;
    /** Every status the item can have, for saving with one of the others. */
    statuses?: string[];
    isNew?: boolean;
    /** How many changes aren't saved yet. */
    unsaved?: number;
    /** Show the shortcut on the button, as power editing does. */
    hints?: boolean;
    /** Throw away the unsaved changes; asks first. */
    onDiscard?: () => void;
  } = $props();

  type Action = { label: string; next?: string };

  const published = $derived(status === 'published');
  // Saving as it is: Ctrl+S, the floating bar, and the main button unless that publishes
  const keep = $derived<Action>({
    label:
      status == null
        ? isNew
          ? m.common_create()
          : m.common_save()
        : published
          ? m.save_update()
          : status === 'draft'
            ? m.save_draft()
            : m.common_save()
  });
  const main = $derived<Action>(
    status == null || published ? keep : { label: m.save_publish(), next: 'published' }
  );
  // The menu's statuses to save as, by name; the current one keeps it, like Ctrl+S
  const saveAs = $derived(status == null ? [] : statuses);
  const canDiscard = $derived(!!onDiscard && unsaved > 0);

  // The button last pressed shows the loader while saving
  let pressed = $state<Action | null>(null);

  function run(action: Action) {
    if (submitting) return;
    pressed = action;
    onSave(action.next);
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

  function shortcut(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 's') return;
    e.preventDefault();
    run(keep);
  }

  async function discard() {
    const ok = await confirm({
      title: m.save_discard_title(),
      body: m.save_discard_body(),
      confirmLabel: m.save_discard(),
      destructive: true
    });
    if (ok) onDiscard?.();
  }
</script>

<svelte:window onkeydown={shortcut} />

{#snippet label(action: Action)}
  {#if submitting && pressed === action}
    <WakeLoader class="size-4" label={action.label} />
  {:else if status == null}
    <Save />
  {/if}
  {action.label}
{/snippet}

<!-- Filled like the header's other main buttons, one piece: each half lights on its own
     hover. The border clip keeps the transparent borders from showing the page between them -->
<ButtonGroup.Root>
  <Button
    size="lg"
    class={['bg-clip-border px-4 font-semibold', headerMainDark]}
    disabled={submitting}
    aria-keyshortcuts={main === keep ? 'Control+S Meta+S' : undefined}
    title={main === keep ? `${main.label} (${keyLabel('Ctrl S')})` : undefined}
    onclick={() => run(main)}
  >
    {@render label(main)}
    {#if hints && main === keep}
      <Kbd
        keys="Ctrl S"
        class="bg-primary-foreground/15 border-primary-foreground/30 text-primary-foreground max-sm:hidden"
      />
    {/if}
  </Button>
  {#if saveAs.length || canDiscard}
    <DropdownMenu.Root>
      <DropdownMenu.Trigger disabled={submitting}>
        {#snippet child({ props })}
          <Button
            {...props}
            size="icon-lg"
            class={['bg-clip-border', headerMainDark]}
            aria-label={m.save_more()}
            title={m.save_more()}
          >
            <ChevronDown />
          </Button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" class="w-52">
        {#if saveAs.length}
          <DropdownMenu.Label class="text-muted-foreground text-xs">
            {m.save_as_label()}
          </DropdownMenu.Label>
          {#each saveAs as value (value)}
            <DropdownMenu.Item
              onSelect={() => run(value === status ? keep : { label: value, next: value })}
            >
              <StatusDot status={value} />
              {#if value === status}
                <DropdownMenu.Shortcut>{keyLabel('Ctrl S')}</DropdownMenu.Shortcut>
              {/if}
            </DropdownMenu.Item>
          {/each}
        {/if}
        {#if canDiscard}
          {#if saveAs.length}<DropdownMenu.Separator />{/if}
          <DropdownMenu.Item variant="destructive" onSelect={discard}>
            <Undo2 />{m.save_discard_changes()}
          </DropdownMenu.Item>
        {/if}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  {/if}
</ButtonGroup.Root>

{#if unsaved > 0 || submitting}
  <FloatingBar label={unsavedLabel} role="status">
    <span class="pr-3 text-sm font-semibold whitespace-nowrap">{unsavedLabel}</span>
    {#if onDiscard}
      <button type="button" class={barButton()} disabled={submitting} onclick={discard}>
        {m.save_discard()}
      </button>
    {/if}
    <button
      type="button"
      class={barButton('primary')}
      disabled={submitting}
      aria-keyshortcuts="Control+S Meta+S"
      onclick={() => run(keep)}
    >
      {#if submitting}<WakeLoader label={keep.label} />{/if}
      {keep.label}
      {#if hints}
        <Kbd
          keys="Ctrl S"
          class="bg-primary-foreground/15 border-primary-foreground/30 text-primary-foreground max-sm:hidden"
        />
      {/if}
    </button>
  </FloatingBar>
{/if}
