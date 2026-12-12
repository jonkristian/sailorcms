<script lang="ts">
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { m } from '$sailor/i18n';
  import Kbd from './Kbd.svelte';
  import MetaLabel from './MetaLabel.svelte';
  import {
    shortcutsDialog,
    shortcutSections,
    type ShortcutSection
  } from 'sailorcms/core/ui/shortcuts.svelte';
  import { inDialog, isTyping } from './editor/editor-layout.svelte';

  /**
   * The keyboard shortcuts, opened with `?` anywhere in the admin: the ones that work
   * everywhere, then what the screen that's open adds.
   */
  const sections = $derived<ShortcutSection[]>([
    {
      title: m.shortcuts_everywhere(),
      shortcuts: [
        { keys: ['Ctrl K'], label: m.shortcuts_key_search() },
        { keys: ['Ctrl .'], label: m.shortcuts_key_layout() },
        { keys: ['?'], label: m.shortcuts_key_shortcuts() }
      ]
    },
    ...shortcutSections()
  ]);

  function onKey(e: KeyboardEvent) {
    if (e.key !== '?' || isTyping(e) || inDialog(e)) return;
    e.preventDefault();
    shortcutsDialog.open = true;
  }
</script>

<svelte:window onkeydown={onKey} />

<Dialog.Root bind:open={shortcutsDialog.open}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{m.shortcuts_title()}</Dialog.Title>
    </Dialog.Header>
    <div class="flex max-h-[70vh] flex-col gap-6 overflow-y-auto">
      {#each sections as section (section.title)}
        <section class="flex flex-col gap-2">
          <MetaLabel>{section.title}</MetaLabel>
          <dl class="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
            {#each section.shortcuts as shortcut (shortcut.label)}
              <dt class="first-letter:uppercase">{shortcut.label}</dt>
              <dd class="flex justify-end gap-1">
                {#each shortcut.keys as key (key)}<Kbd keys={key} />{/each}
              </dd>
            {/each}
          </dl>
        </section>
      {/each}
    </div>
  </Dialog.Content>
</Dialog.Root>
