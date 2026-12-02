<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import X from '@lucide/svelte/icons/x';
  import Search from '@lucide/svelte/icons/search';
  import { m } from '$sailor/i18n';
  import { formatRelativeTime } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import StatusDot from '../StatusDot.svelte';
  import IconAction from './IconAction.svelte';
  import { itemList, loadItems, relatedItems } from './item-list.svelte';

  /**
   * The collection's items beside the editor, with a title search: the most recently
   * updated, or those related to the item being edited. The item being edited is marked.
   */
  let {
    collectionSlug,
    name,
    currentId,
    onClose
  }: {
    collectionSlug: string;
    /** The collection's plural name, e.g. "Pages". */
    name: string;
    currentId?: string | null;
    onClose: () => void;
  } = $props();

  let timer: ReturnType<typeof setTimeout> | undefined;

  function onSearch() {
    clearTimeout(timer);
    timer = setTimeout(() => loadItems(collectionSlug, itemList.search), 250);
  }

  // Fresh on open, keeping a search already typed in this collection
  onMount(() => {
    loadItems(collectionSlug, itemList.slug === collectionSlug ? itemList.search : '');
    return () => clearTimeout(timer);
  });

  const scrollIntoView = (el: HTMLElement) => el.scrollIntoView({ block: 'nearest' });

  const related = $derived(relatedItems(collectionSlug));
  const relatedList = $derived(
    (related?.current?.items ?? []).filter((item) =>
      (item.title ?? '').toLowerCase().includes(itemList.search.trim().toLowerCase())
    )
  );
  const listFormat = $derived(new Intl.ListFormat(getUserLocale(), { type: 'conjunction' }));

  function showRelated(on: boolean) {
    itemList.relatedTo = on ? (currentId ?? null) : null;
  }

  // Moving away from the related list, to an item not in it, lists that item's relations
  afterNavigate(() => {
    const anchor = itemList.relatedTo;
    if (!anchor || !currentId || currentId === anchor) return;
    if (!related?.current?.items.some((item) => item.id === currentId)) {
      itemList.relatedTo = currentId;
    }
  });
</script>

{#snippet entry(item: { id: string; title: string | null; status: string | null }, meta: string)}
  {@const current = item.id === currentId}
  <li>
    <a
      href="/sailor/collections/{collectionSlug}/{item.id}"
      aria-current={current ? 'page' : undefined}
      {@attach current && scrollIntoView}
      class={[
        'flex flex-col gap-0.5 rounded-lg px-2 py-2',
        current ? 'bg-secondary' : 'hover:bg-muted'
      ]}
    >
      <span class={['truncate text-sm', current ? 'font-semibold' : 'font-medium']}>
        {item.title || m.editor_items_untitled()}
      </span>
      <span class="text-muted-foreground flex items-center gap-2 text-xs">
        {#if item.status}<StatusDot status={item.status} />{/if}
        {#if meta}<span class="truncate">{meta}</span>{/if}
      </span>
    </a>
  </li>
{/snippet}

<section aria-label={name} class="flex min-h-0 flex-col gap-3">
  <div class="flex items-center gap-1">
    <h2 class="flex-1 text-sm font-semibold">{name}</h2>
    <IconAction icon={X} label={m.common_close()} onclick={onClose} />
  </div>
  <label class="border-input bg-background flex h-9 items-center gap-2 rounded-md border px-2.5">
    <Search class="text-muted-foreground size-4 shrink-0" />
    <input
      type="search"
      bind:value={itemList.search}
      oninput={onSearch}
      placeholder={m.editor_items_search({ name: name.toLowerCase() })}
      class="min-w-0 flex-1 bg-transparent text-sm outline-none"
    />
  </label>
  <div
    class="bg-muted flex rounded-lg p-0.5 text-[13px] font-semibold"
    role="radiogroup"
    aria-label={m.editor_items_which()}
  >
    {#each [false, true] as on (on)}
      {@const active = !!itemList.relatedTo === on}
      <button
        type="button"
        role="radio"
        aria-checked={active}
        class={[
          'flex-1 rounded-md py-1',
          active ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
        ]}
        onclick={() => showRelated(on)}
      >
        {on ? m.editor_items_related() : m.editor_items_recent()}
      </button>
    {/each}
  </div>
  {#if itemList.relatedTo}
    <p class="text-muted-foreground text-xs">{m.editor_related_hint()}</p>
    <ol
      class={['-mx-1 flex flex-col gap-0.5', related?.loading && 'opacity-60']}
      aria-busy={related?.loading}
    >
      {#each relatedList as item (item.id)}
        {@render entry(
          item,
          m.editor_related_shares({
            list: listFormat.format([
              ...item.shares.map((label) => label.toLowerCase()),
              ...(item.author ? [m.editor_related_author()] : [])
            ])
          })
        )}
      {:else}
        {#if related?.current}
          <li class="text-muted-foreground px-2 py-4 text-sm">{m.editor_related_empty()}</li>
        {/if}
      {/each}
    </ol>
  {:else}
    <ol
      class={['-mx-1 flex flex-col gap-0.5', itemList.loading && 'opacity-60']}
      aria-busy={itemList.loading}
    >
      {#each itemList.items as item (item.id)}
        {@render entry(
          item,
          item.updated_at ? formatRelativeTime(item.updated_at, getUserLocale()) : ''
        )}
      {:else}
        {#if !itemList.loading}
          <li class="text-muted-foreground px-2 py-4 text-sm">{m.editor_items_empty()}</li>
        {/if}
      {/each}
    </ol>
  {/if}
</section>
