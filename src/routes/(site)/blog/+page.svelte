<script lang="ts">
  import type { PageData } from './$types';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { formatDate, isoDate } from '../format';

  const { data }: { data: PageData } = $props();
  const lang = $derived(page.data.siteSettings?.siteLang);
</script>

<svelte:head>
  <title>Blog</title>
</svelte:head>

<div class="wrap">
  <header class="page-head">
    <h1>Blog</h1>
  </header>

  {#if data.posts.length === 0}
    <p class="empty">
      No posts yet. Publish one in the admin's Posts collection and it appears here.
    </p>
  {:else}
    <ol class="entries">
      {#each data.posts as post (post.id || post.slug)}
        <li class="entry dated">
          <time class="meta" datetime={isoDate(post.created_at)}>
            {formatDate(post.created_at, lang)}
          </time>
          <div class="entry-body">
            <h2><a href={resolve('/(site)/blog/[slug]', { slug: post.slug })}>{post.title}</a></h2>
            {#if post.excerpt}<p>{post.excerpt}</p>{/if}
          </div>
        </li>
      {/each}
    </ol>
  {/if}

  {#if data.pagination && data.pagination.totalPages > 1}
    <nav class="pager" aria-label="More posts">
      {#if data.pagination.hasPreviousPage}
        <a href="?page={data.pagination.page - 1}">Newer posts</a>
      {:else}<span></span>{/if}
      <span class="meta">Page {data.pagination.page} of {data.pagination.totalPages}</span>
      {#if data.pagination.hasNextPage}
        <a href="?page={data.pagination.page + 1}">Older posts</a>
      {:else}<span></span>{/if}
    </nav>
  {/if}
</div>
