<script lang="ts">
  import type { PageData } from './$types';
  import { resolve } from '$app/paths';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>Pages</title>
</svelte:head>

<div class="wrap">
  <header class="page-head">
    <h1>Pages</h1>
  </header>

  {#if data.pages.length === 0}
    <p class="empty">
      No pages yet. Publish one in the admin's Pages collection and it appears here.
    </p>
  {:else}
    <ul class="entries">
      {#each data.pages as item (item.id || item.slug)}
        <li class="entry">
          <h2><a href={resolve('/(site)/[...path]', { path: item.url.slice(1) })}>{item.title}</a></h2>
          {#if item.excerpt}<p>{item.excerpt}</p>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
