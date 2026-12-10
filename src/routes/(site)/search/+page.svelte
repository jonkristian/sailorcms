<script lang="ts">
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  function resultHref(r: NonNullable<PageData['results']>['items'][number]): string {
    if (r.entityType === 'collection' && r.item?.url) return r.item.url;
    return `/${r.entityName}/${r.item?.slug ?? ''}`;
  }

  function pageHref(p: number, q: string): string {
    const params = new URLSearchParams();
    params.set('q', q);
    if (p > 1) params.set('page', String(p));
    return `/search?${params.toString()}`;
  }
</script>

<svelte:head>
  <title>{data.query ? `Search: ${data.query}` : 'Search'}</title>
  <!-- Results pages are endless variations of the site's own content -->
  <meta name="robots" content="noindex, follow" />
</svelte:head>

<div class="wrap">
  <header class="page-head">
    <h1>Search</h1>
    <form method="GET" class="search" role="search">
      <label class="visually-hidden" for="q">Search the site</label>
      <input
        id="q"
        type="search"
        name="q"
        value={data.query}
        placeholder="Posts, pages, questions…"
      />
      <button type="submit" class="button primary">Search</button>
    </form>
  </header>

  {#if !data.query}
    <p class="meta">Search every post, page and FAQ on the site.</p>
  {:else if !data.results || data.results.items.length === 0}
    <p class="empty">Nothing matches “{data.query}”. Try fewer or different words.</p>
  {:else}
    <p class="meta count">
      {data.results.total}
      {data.results.total === 1 ? 'result' : 'results'} for “{data.query}”
    </p>
    <ul class="entries">
      {#each data.results.items as r (`${r.entityType}:${r.entityName}:${r.item.id}`)}
        <li class="entry">
          <span class="meta kind">{r.entityName}</span>
          <h2><a href={resultHref(r)}>{r.item.title ?? r.item.slug ?? 'Untitled'}</a></h2>
          {#if r.snippet}<p>{r.snippet}</p>{/if}
        </li>
      {/each}
    </ul>

    {#if data.results.pagination && data.results.pagination.totalPages > 1}
      <nav class="pager" aria-label="More results">
        {#if data.results.pagination.hasPreviousPage}
          <a href={pageHref(data.results.pagination.page - 1, data.query)}>Previous results</a>
        {:else}<span></span>{/if}
        <span class="meta">
          Page {data.results.pagination.page} of {data.results.pagination.totalPages}
        </span>
        {#if data.results.pagination.hasNextPage}
          <a href={pageHref(data.results.pagination.page + 1, data.query)}>More results</a>
        {:else}<span></span>{/if}
      </nav>
    {/if}
  {/if}
</div>

<style>
  .search {
    display: flex;
    gap: 0.75rem;
    max-width: var(--read);
    padding-top: 0.5rem;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 0.7rem 1rem;
    font: inherit;
    font-size: var(--step-1);
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 0.6rem;
  }

  input:focus {
    border-color: var(--accent);
    outline: none;
    box-shadow: 0 0 0 3px color-mix(in oklab, var(--focus) 40%, transparent);
  }

  .count {
    padding-bottom: 1rem;
  }

  .kind {
    text-transform: capitalize;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
