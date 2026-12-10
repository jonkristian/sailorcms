<script lang="ts">
  import { resolve } from '$app/paths';
  import Horizon from './Horizon.svelte';
  import { formatDate, isoDate } from './format';

  let { data } = $props();

  const siteName = $derived(data.siteSettings?.siteName || 'Sailor');
  const lang = $derived(data.siteSettings?.siteLang);
  // A fresh install has no content yet: the front page says where to start instead
  const empty = $derived(!data.posts.length && !data.pages.length);
</script>

<svelte:head>
  <title>{siteName}</title>
  {#if data.siteSettings?.siteDescription}
    <meta name="description" content={data.siteSettings.siteDescription} />
  {/if}
</svelte:head>

<section class="hero">
  <div class="wrap hero-text">
    <h1>{siteName}</h1>
    {#if data.siteSettings?.siteDescription}
      <p class="standfirst">{data.siteSettings.siteDescription}</p>
    {:else if empty}
      <p class="standfirst">
        Your site is running. Sign in to add pages and posts, and set its name and description under
        Settings.
      </p>
    {/if}
    <div class="actions">
      {#if empty}
        <a class="button primary" href="/sailor" data-sveltekit-reload>Open the admin</a>
      {:else}
        {#if data.posts.length}
          <a class="button primary" href={resolve('/(site)/blog')}>Read the blog</a>
        {/if}
        <a class="button quiet" href="/sailor" data-sveltekit-reload>Edit this site</a>
      {/if}
    </div>
  </div>
  <Horizon />
</section>

{#if !empty}
  <div class="wrap columns">
    <section class="latest" aria-labelledby="latest-heading">
      <h2 id="latest-heading">Latest posts</h2>
      {#if data.posts.length}
        <ol class="entries">
          {#each data.posts as post (post.id)}
            <li class="entry dated">
              <time class="meta" datetime={isoDate(post.created_at)}>
                {formatDate(post.created_at, lang)}
              </time>
              <div class="entry-body">
                <h3>
                  <a href={resolve('/(site)/blog/[slug]', { slug: post.slug })}>{post.title}</a>
                </h3>
                {#if post.excerpt}<p>{post.excerpt}</p>{/if}
              </div>
            </li>
          {/each}
        </ol>
        <a class="more" href={resolve('/(site)/blog')}>All posts</a>
      {:else}
        <p class="empty">Posts you publish in the admin show up here.</p>
      {/if}
    </section>

    <section class="pages" aria-labelledby="pages-heading">
      <h2 id="pages-heading">Pages</h2>
      {#if data.pages.length}
        <ul class="page-list">
          {#each data.pages as item (item.id)}
            <li><a href={resolve('/(site)/[...path]', { path: item.url.slice(1) })}>{item.title}</a></li>
          {/each}
        </ul>
      {:else}
        <p class="empty">Published pages are listed here.</p>
      {/if}
    </section>
  </div>
{/if}

<style>
  .hero {
    display: flex;
    flex-direction: column;
    gap: 2rem;
    padding-top: clamp(3.5rem, 10vw, 7rem);
  }

  .hero-text {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  h1 {
    font-size: var(--step-hero);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1;
    max-width: 14ch;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    padding-top: 0.5rem;
  }

  .columns {
    display: grid;
    gap: 3rem;
    padding-top: clamp(2.5rem, 6vw, 4rem);
  }

  @media (min-width: 60rem) {
    .columns {
      grid-template-columns: 2fr 1fr;
      gap: 4rem;
    }
  }

  section > h2 {
    font-size: var(--step-2);
    padding-bottom: 1rem;
  }

  .latest {
    display: flex;
    flex-direction: column;
  }

  .more {
    align-self: flex-start;
    padding-top: 1.25rem;
    font-weight: 600;
  }

  .page-list {
    list-style: none;
    padding: 0;
    border-top: 1px solid var(--line);
  }

  .page-list li {
    border-bottom: 1px solid var(--line);
  }

  .page-list a {
    display: block;
    padding-block: 0.85rem;
    color: var(--ink);
    font-weight: 600;
    text-decoration: none;
  }

  .page-list a:hover {
    color: var(--accent);
  }
</style>
