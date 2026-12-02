<script lang="ts">
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import Search from '@lucide/svelte/icons/search';
  import Kbd from '../Kbd.svelte';
  import { m } from '$sailor/i18n';
  import {
    blockFieldLabels,
    blockIcon,
    recentBlockSlugs,
    rememberBlock,
    type BlockOption
  } from './blocks';

  /**
   * Choose a block type to add. A modal with search, category filters and a preview,
   * since an instance can have any number of block types.
   */
  let {
    open = $bindable(false),
    blocks,
    where,
    onPick
  }: {
    open?: boolean;
    blocks: BlockOption[];
    /** Where the block lands, e.g. "after 3. Hero". */
    where?: string;
    onPick: (slug: string) => void;
  } = $props();

  const uid = $props.id();
  // Recents repeat items already in the list, so they only earn a place in longer lists
  const RECENT_FROM = 9;

  let query = $state('');
  let category = $state<string | null>(null);
  let selected = $state(0);
  let recent = $state(recentBlockSlugs());

  const categories = $derived([
    ...new Set(blocks.map((b) => b.category).filter((c): c is string => !!c))
  ]);

  const sections = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const matches = blocks.filter(
      (b) =>
        (!category || b.category === category) &&
        (!q || `${b.name} ${b.description ?? ''} ${b.category ?? ''}`.toLowerCase().includes(q))
    );
    const browsing = !q && !category;
    const out: { title: string | null; items: BlockOption[] }[] = [];

    if (browsing && blocks.length >= RECENT_FROM) {
      const items = recent
        .map((slug) => blocks.find((b) => b.slug === slug))
        .filter((b): b is BlockOption => !!b);
      out.push({ title: m.editor_picker_recent(), items });
    }
    if (browsing && categories.length > 1) {
      for (const c of categories)
        out.push({ title: c, items: matches.filter((b) => b.category === c) });
      out.push({ title: m.editor_picker_other(), items: matches.filter((b) => !b.category) });
    } else {
      out.push({ title: null, items: matches });
    }
    return out.filter((s) => s.items.length);
  });

  const flat = $derived(sections.flatMap((s) => s.items));
  const offsets = $derived(
    sections.map((_, i) => sections.slice(0, i).reduce((n, s) => n + s.items.length, 0))
  );
  const active = $derived(Math.max(0, Math.min(selected, flat.length - 1)));
  const current = $derived(flat[active]);

  function reset() {
    query = '';
    category = null;
    selected = 0;
  }

  function pick(block: BlockOption | undefined) {
    if (!block) return;
    rememberBlock(block.slug);
    recent = recentBlockSlugs();
    open = false;
    reset();
    onPick(block.slug);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selected = Math.min(active + 1, flat.length - 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selected = Math.max(active - 1, 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(current);
    }
  }

  const keepInView = (el: HTMLElement) => el.scrollIntoView({ block: 'nearest' });
</script>

<Dialog.Root bind:open onOpenChange={(next) => !next && reset()}>
  <Dialog.Content class="flex h-[min(38rem,85vh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
    <div class="flex flex-col gap-3 border-b p-4">
      <Dialog.Header class="flex-row flex-wrap items-baseline gap-x-3 gap-y-0 pr-8">
        <Dialog.Title>{m.editor_picker_title()}</Dialog.Title>
        {#if where}<Dialog.Description>{where}</Dialog.Description>{/if}
      </Dialog.Header>
      <label class="relative">
        <span class="sr-only">{m.editor_picker_search()}</span>
        <Search
          class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        />
        <Input
          bind:value={query}
          oninput={() => (selected = 0)}
          onkeydown={onKey}
          placeholder={m.editor_picker_search()}
          autocomplete="off"
          role="combobox"
          aria-expanded="true"
          aria-controls="{uid}-list"
          aria-activedescendant={current ? `${uid}-${active}` : undefined}
          class="pl-9"
        />
      </label>
      {#if categories.length > 1}
        <div class="flex flex-wrap gap-1.5">
          {#each [null, ...categories] as c (c)}
            <button
              type="button"
              aria-pressed={c === category}
              onclick={() => {
                category = c;
                selected = 0;
              }}
              class={[
                'rounded-full px-3 py-1 text-[13px] font-semibold',
                c === category
                  ? 'bg-foreground text-background'
                  : 'bg-secondary text-muted-foreground hover:text-foreground'
              ]}
            >
              {c ?? m.editor_picker_all()}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_15rem]">
      <div
        id="{uid}-list"
        class="overflow-y-auto p-2"
        role="listbox"
        aria-label={m.editor_picker_title()}
      >
        {#each sections as section, s (section.title ?? s)}
          <div class="flex flex-col pb-2" role="group" aria-label={section.title ?? undefined}>
            {#if section.title}
              <p class="text-muted-foreground px-2 pt-1 pb-1.5 text-[13px] font-semibold">
                {section.title}
              </p>
            {/if}
            {#each section.items as block, i (block.slug)}
              {@const index = offsets[s] + i}
              {@const Icon = blockIcon(block)}
              <button
                type="button"
                id="{uid}-{index}"
                role="option"
                aria-selected={index === active}
                tabindex="-1"
                onmouseenter={() => (selected = index)}
                onclick={() => pick(block)}
                class={[
                  'flex items-center gap-3 rounded-lg px-2 py-2 text-left',
                  index === active && 'bg-secondary'
                ]}
                {@attach index === active ? keepInView : undefined}
              >
                <span
                  class="bg-card flex size-8 shrink-0 items-center justify-center rounded-md border"
                >
                  <Icon class="size-4" />
                </span>
                <span class="min-w-0">
                  <span class="block font-semibold">{block.name}</span>
                  {#if block.description}
                    <span class="text-muted-foreground block truncate text-[13px]"
                      >{block.description}</span
                    >
                  {/if}
                </span>
              </button>
            {/each}
          </div>
        {:else}
          <div class="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <p class="font-semibold">{m.editor_picker_empty({ query: query.trim() })}</p>
            <p class="text-muted-foreground text-[13px]">{m.editor_picker_empty_hint()}</p>
          </div>
        {/each}
      </div>

      {#if current}
        {@const Icon = blockIcon(current)}
        {@const fields = blockFieldLabels(current)}
        <aside
          class="bg-muted/40 hidden min-h-0 flex-col gap-3 overflow-y-auto border-l p-4 sm:flex"
        >
          <span
            class="bg-card ring-border flex size-10 items-center justify-center rounded-lg ring-1"
          >
            <Icon class="size-5" />
          </span>
          <div>
            <p class="font-semibold">{current.name}</p>
            {#if current.category}<p class="text-muted-foreground text-[13px]">
                {current.category}
              </p>{/if}
          </div>
          {#if current.description}<p class="text-sm">{current.description}</p>{/if}
          {#if fields.length}
            <div class="flex flex-col gap-1">
              <span class="text-sm font-semibold">{m.editor_picker_fields()}</span>
              <span class="text-muted-foreground text-[13px]">{fields.join(', ')}</span>
            </div>
          {/if}
          <Button class="mt-auto" onclick={() => pick(current)}
            >{m.editor_picker_add({ name: current.name })}</Button
          >
        </aside>
      {/if}
    </div>

    <div
      class="text-muted-foreground hidden items-center gap-3 border-t px-4 py-2.5 text-[13px] sm:flex"
    >
      <span><Kbd keys="↑" /> <Kbd keys="↓" /> {m.editor_picker_key_choose()}</span>
      <span><Kbd keys="↵" /> {m.editor_picker_key_add()}</span>
      <span><Kbd keys="Esc" /> {m.editor_picker_key_close()}</span>
      <span class="ml-auto">{m.editor_picker_count({ count: blocks.length })}</span>
    </div>
  </Dialog.Content>
</Dialog.Root>
