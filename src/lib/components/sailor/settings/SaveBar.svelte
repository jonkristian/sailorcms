<script lang="ts">
  import { m } from '$sailor/i18n';
  import { onMount } from 'svelte';
  import { provideShortcuts } from 'sailorcms/core/ui/shortcuts.svelte';
  import Kbd from '../Kbd.svelte';
  import FloatingBar from '../FloatingBar.svelte';
  import WakeLoader from '../harbour/WakeLoader.svelte';
  import { barButton } from '../floating-bar';
  import { useUnsavedChanges } from 'sailorcms/core/hooks/unsaved-changes.svelte';

  /**
   * Shown only while there are changes: discard them, or save with the button or Ctrl+S.
   * Warns before leaving with changes unsaved.
   */
  let {
    dirty,
    saving = false,
    onSave,
    onDiscard
  }: { dirty: boolean; saving?: boolean; onSave: () => void; onDiscard: () => void } = $props();

  useUnsavedChanges(() => dirty);

  onMount(() =>
    provideShortcuts('save', () => ({
      title: m.shortcuts_page(),
      shortcuts: [{ keys: ['Ctrl S'], label: m.shortcuts_key_save() }]
    }))
  );

  function shortcut(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 's') return;
    if (!dirty) return;
    e.preventDefault();
    if (!saving) onSave();
  }
</script>

<svelte:window onkeydown={shortcut} />

{#if dirty}
  <FloatingBar label={m.save_unsaved_changes()} role="status">
    <span class="pr-3 text-sm font-semibold whitespace-nowrap">{m.save_unsaved_changes()}</span>
    <button type="button" class={barButton()} onclick={onDiscard} disabled={saving}>
      {m.save_discard()}
    </button>
    <button
      type="button"
      class={barButton('primary')}
      onclick={onSave}
      disabled={saving}
      aria-keyshortcuts="Control+S Meta+S"
    >
      {#if saving}<WakeLoader label={m.common_saving()} />{/if}
      {m.common_save()}
      <Kbd
        keys="Ctrl S"
        class="bg-primary-foreground/15 border-primary-foreground/30 text-primary-foreground max-sm:hidden"
      />
    </button>
  </FloatingBar>
{/if}
