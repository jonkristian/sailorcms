<script lang="ts">
  import type { PageData } from './$types';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { formatDate, isoDate } from '../../format';

  const { data }: { data: PageData } = $props();
  const lang = $derived(page.data.siteSettings?.siteLang);
  const updated = $derived(
    data.post.updated_at &&
      formatDate(data.post.updated_at, lang) !== formatDate(data.post.created_at, lang)
  );
</script>

<svelte:head>
  {@html data.metaTags}
  {@html data.jsonLd}
</svelte:head>

<article class="wrap post">
  <header class="page-head">
    <p class="meta">
      <time datetime={isoDate(data.post.created_at)}>{formatDate(data.post.created_at, lang)}</time
      >{#if updated}, updated {formatDate(data.post.updated_at, lang)}{/if}
    </p>
    <h1>{data.post.title}</h1>
    {#if data.post.excerpt}<p class="standfirst">{data.post.excerpt}</p>{/if}
  </header>

  {#if data.post.content}
    <div class="prose">{@html data.post.content}</div>
  {/if}

  {#if data.relatedPosts.length > 0}
    <section class="related" aria-labelledby="related-heading">
      <h2 id="related-heading">More from the blog</h2>
      <ul class="entries">
        {#each data.relatedPosts as related (related.id || related.slug)}
          <li class="entry">
            <h3>
              <a href={resolve('/(site)/blog/[slug]', { slug: related.slug })}>{related.title}</a>
            </h3>
            {#if related.excerpt}<p>{related.excerpt}</p>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</article>

<style>
  .post {
    display: flex;
    flex-direction: column;
  }

  .related {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    max-width: var(--read);
    padding-top: clamp(3rem, 8vw, 5rem);
  }

  .related h2 {
    font-size: var(--step-2);
  }
</style>
