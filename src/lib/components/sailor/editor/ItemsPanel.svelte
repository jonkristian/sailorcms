<script lang="ts">
  import { plainTitle } from 'sailorcms/core/content/display';
  import PanelHeader from './PanelHeader.svelte';
  import SearchField from 'sailorcms/components/sailor/SearchField.svelte';
  import SegmentedControl from 'sailorcms/components/sailor/SegmentedControl.svelte';
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { m } from '$sailor/i18n';
  import { formatRelativeTime } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import StatusDot from '../StatusDot.svelte';
  import { itemList, loadItems, loadMore, relatedItems } from './item-list.svelte';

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
    /** Adds a header with the name and a close button. */
    onClose?: () => void;
  } = $props();

  let timer: ReturnType<typeof setTimeout> | undefined;

  function onSearch() {
    clearTimeout(timer);
    timer = setTimeout(() => loadItems(collectionSlug, itemList.search), 250);
  }

  // Fresh on open, keeping the search and how many were shown in this collection
  onMount(() => {
    const same = itemList.slug === collectionSlug;
    loadItems(collectionSlug, same ? itemList.search : '', same ? itemList.limit : undefined);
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
  {const current = $derived(item.id === currentId)}
  <li>
    <a
      href="/sailor/collections/{collectionSlug}/{item.id}"
      aria-current={current ? 'page' : undefined}
      {@attach current && scrollIntoView}
      class={[
        'flex flex-col gap-1 rounded-lg px-2 py-2',
        current ? 'bg-secondary' : 'hover:bg-muted'
      ]}
    >
      <span class={['truncate text-sm', current ? 'font-semibold' : 'font-medium']}>
        {plainTitle(item.title) || m.editor_items_untitled()}
      </span>
      <span class="text-muted-foreground flex items-center gap-2 text-xs">
        {#if item.status}<StatusDot status={item.status} />{/if}
        {#if meta}<span class="truncate">{meta}</span>{/if}
      </span>
    </a>
  </li>
{/snippet}

<section aria-label={name} class="flex min-h-0 flex-col gap-3">
  {#if onClose}<PanelHeader title={name} {onClose} />{/if}
  <SearchField
    bind:value={itemList.search}
    oninput={onSearch}
    placeholder={m.editor_items_search({ name: name.toLowerCase() })}
  />
  <SegmentedControl
    options={[
      { value: false, label: m.editor_items_recent() },
      { value: true, label: m.editor_items_related() }
    ]}
    value={!!itemList.relatedTo}
    onChange={showRelated}
    label={m.editor_items_which()}
  />
  {#if itemList.relatedTo}
    {#if relatedList.length}
      <p class="text-muted-foreground text-hint">{m.editor_related_hint()}</p>
      <ol
        class={['-mx-1 flex flex-col gap-1', related?.loading && 'opacity-60']}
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
        {/each}
      </ol>
    {:else if related?.current}
      <p class="text-muted-foreground text-hint">{m.editor_related_empty()}</p>
    {/if}
  {:else}
    <ol
      class={['-mx-1 flex flex-col gap-1', itemList.loading && 'opacity-60']}
      aria-busy={itemList.loading}
    >
      {#each itemList.items as item (item.id)}
        {@render entry(
          item,
          item.updated_at ? formatRelativeTime(item.updated_at, getUserLocale()) : ''
        )}
      {:else}
        {#if !itemList.loading}
          <li class="text-muted-foreground text-hint px-2 py-4">{m.editor_items_empty()}</li>
        {/if}
      {/each}
      {#if itemList.more}
        <li>
          <button
            type="button"
            onclick={() => loadMore(collectionSlug)}
            disabled={itemList.loading}
            class="text-primary-ink hover:bg-muted w-full rounded-lg px-2 py-2 text-left text-sm font-medium"
          >
            {m.editor_items_more()}
          </button>
        </li>
      {/if}
    </ol>
  {/if}
</section>
