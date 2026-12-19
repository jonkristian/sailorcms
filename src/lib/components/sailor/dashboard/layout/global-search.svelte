<script lang="ts">
  import { plainTitle } from 'sailorcms/core/content/display';
  import * as Command from 'sailorcms/components/ui/command/index.js';
  import { adminSearch } from 'sailorcms/remote/admin-search.remote.js';
  import type { AdminSearchResult } from 'sailorcms/remote/admin-search.remote.js';
  import { m } from '$sailor/i18n';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { globalSearch } from './search-state.svelte';
  import { palette, matchCommands, type PaletteCommand } from 'sailorcms/core/ui/palette.svelte';
  import Kbd from 'sailorcms/components/sailor/Kbd.svelte';
  import { tick } from 'svelte';
  import Keyboard from '@lucide/svelte/icons/keyboard';
  import Rows3 from '@lucide/svelte/icons/rows-3';
  import { shortcutsDialog } from 'sailorcms/core/ui/shortcuts.svelte';
  import { toggleEditorLayout } from '../../editor/editor-layout.svelte';

  const EMPTY: AdminSearchResult = {
    content: [],
    files: [],
    users: [],
    destinations: [],
    total: 0
  };

  let value = $state('');
  let results = $state<AdminSearchResult>(EMPTY);
  let loading = $state(false);

  // Available on every screen, after what the open page offers
  const general = $derived<PaletteCommand[]>([
    {
      id: 'compact',
      group: m.palette_group_general(),
      icon: Rows3,
      keys: 'Ctrl .',
      label: m.editor_compact(),
      run: toggleEditorLayout
    },
    {
      id: 'shortcuts',
      group: m.palette_group_general(),
      icon: Keyboard,
      keys: '?',
      label: m.shortcuts_title(),
      run: () => (shortcutsDialog.open = true)
    }
  ]);

  // The open page's commands that match, under their headings in the order the page gave them
  const commandGroups = $derived.by(() => {
    const groups: [string, PaletteCommand[]][] = [];
    for (const command of matchCommands([...palette.commands, ...general], value)) {
      const group = groups.find(([heading]) => heading === command.group);
      if (group) group[1].push(command);
      else groups.push([command.group, [command]]);
    }
    return groups;
  });

  // Closes first, so a command that opens a dialog of its own isn't under this one
  async function runCommand(command: PaletteCommand) {
    globalSearch.open = false;
    await tick();
    command.run();
  }

  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let inflightToken = 0;

  function scheduleSearch() {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    const q = value.trim();
    if (!q) {
      results = EMPTY;
      loading = false;
      return;
    }
    loading = true;
    pendingTimer = setTimeout(() => {
      void runSearch(q);
    }, 600);
  }

  async function runSearch(q: string) {
    const token = ++inflightToken;
    try {
      const next = await adminSearch({ q });
      // Drop stale responses — only keep the most recent token's result.
      if (token !== inflightToken) return;
      results = next;
    } catch (err) {
      if (token !== inflightToken) return;
      console.error('admin search failed', err);
      results = EMPTY;
    } finally {
      if (token === inflightToken) loading = false;
    }
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      value = '';
      results = EMPTY;
      loading = false;
      inflightToken++; // invalidate any inflight response
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
    }
  }

  function onWindowKey(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      globalSearch.open = !globalSearch.open;
    }
  }

  // After clicking a result, the LinkItem navigates; close the dialog so
  // the next open starts fresh.
  function closeDialog() {
    globalSearch.open = false;
  }
</script>

<svelte:window onkeydown={onWindowKey} />

<Command.Dialog
  bind:open={globalSearch.open}
  onOpenChange={handleOpenChange}
  shouldFilter={false}
  title={m.omnibar_placeholder()}
  description={m.omnibar_placeholder()}
>
  <Command.Input bind:value oninput={scheduleSearch} placeholder={m.omnibar_placeholder()} />
  <Command.List>
    {#if loading}
      <Command.Loading
        class="text-muted-foreground text-hint flex items-center justify-center gap-2 py-6"
      >
        <WakeLoader class="size-4" label={m.common_searching()} />{m.common_searching()}
      </Command.Loading>
    {/if}

    {#each commandGroups as [heading, commands] (heading)}
      <Command.Group {heading}>
        {#each commands as command (command.id)}
          {const Icon = $derived(command.icon)}
          <Command.Item value="command:{command.id}" onSelect={() => runCommand(command)}>
            {#if Icon}<Icon class="text-muted-foreground" />{/if}
            <span class="truncate">{command.label}</span>
            {#if command.hint}
              <span class="text-muted-foreground truncate text-xs">{command.hint}</span>
            {/if}
            {#if command.keys}
              <Command.Shortcut><Kbd keys={command.keys} class="max-sm:hidden" /></Command.Shortcut>
            {/if}
          </Command.Item>
        {/each}
      </Command.Group>
    {/each}

    {#if !loading && value.trim() && results.total === 0 && !commandGroups.length}
      <Command.Empty>{m.omnibar_no_results()}</Command.Empty>
    {/if}

    {#if results.content.length}
      <Command.Group heading={m.omnibar_group_content()}>
        {#each results.content as hit (hit.id)}
          <Command.LinkItem value={hit.id} href={hit.href} onclick={closeDialog}>
            <span class="truncate">{plainTitle(hit.title)}</span>
            {#if hit.subtitle}
              <span class="text-muted-foreground ml-auto truncate text-xs">{hit.subtitle}</span>
            {/if}
          </Command.LinkItem>
        {/each}
      </Command.Group>
    {/if}

    {#if results.files.length}
      <Command.Group heading={m.omnibar_group_files()}>
        {#each results.files as hit (hit.id)}
          <Command.LinkItem value={hit.id} href={hit.href} onclick={closeDialog}>
            <span class="truncate">{plainTitle(hit.title)}</span>
            {#if hit.subtitle}
              <span class="text-muted-foreground ml-auto truncate text-xs">{hit.subtitle}</span>
            {/if}
          </Command.LinkItem>
        {/each}
      </Command.Group>
    {/if}

    {#if results.users.length}
      <Command.Group heading={m.omnibar_group_users()}>
        {#each results.users as hit (hit.id)}
          <Command.LinkItem value={hit.id} href={hit.href} onclick={closeDialog}>
            <span class="truncate">{plainTitle(hit.title)}</span>
            {#if hit.subtitle}
              <span class="text-muted-foreground ml-auto truncate text-xs">{hit.subtitle}</span>
            {/if}
          </Command.LinkItem>
        {/each}
      </Command.Group>
    {/if}

    {#if results.destinations.length}
      <Command.Group heading={m.omnibar_group_destinations()}>
        {#each results.destinations as hit (hit.id)}
          <Command.LinkItem value={hit.id} href={hit.href} onclick={closeDialog}>
            {#if hit.subtitle}
              <span class="text-muted-foreground truncate">{hit.subtitle}</span>
              <span class="text-muted-foreground/60" aria-hidden="true">›</span>
            {/if}
            <span class="truncate">{plainTitle(hit.title)}</span>
          </Command.LinkItem>
        {/each}
      </Command.Group>
    {/if}
  </Command.List>
</Command.Dialog>
