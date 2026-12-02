<script lang="ts">
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { m } from '$sailor/i18n';
  import Kbd from '../Kbd.svelte';

  /** The editor's keyboard shortcuts, opened with `?`. */
  let { open = $bindable(false) }: { open?: boolean } = $props();

  const shortcuts = $derived<[string[], string][]>([
    [['Ctrl K'], m.editor_key_search()],
    [['Ctrl S'], m.editor_key_save()],
    [['J', 'K'], m.editor_key_items()],
    [['Alt ↑', 'Alt ↓'], m.editor_key_step()],
    [['Alt Shift ↑', 'Alt Shift ↓'], m.editor_key_move()],
    [['/'], m.editor_key_slash()],
    [['Ctrl .'], m.editor_key_layout()],
    [['?'], m.editor_key_shortcuts()]
  ]);
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-sm">
    <Dialog.Header>
      <Dialog.Title>{m.editor_shortcuts_title()}</Dialog.Title>
    </Dialog.Header>
    <dl class="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
      {#each shortcuts as [keys, label] (label)}
        <dt class="text-muted-foreground first-letter:uppercase">{label}</dt>
        <dd class="flex justify-end gap-1">
          {#each keys as key (key)}<Kbd keys={key} />{/each}
        </dd>
      {/each}
    </dl>
  </Dialog.Content>
</Dialog.Root>
