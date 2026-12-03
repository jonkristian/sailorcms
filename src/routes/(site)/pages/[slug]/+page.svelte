<script lang="ts">
  import type { PageData } from './$types';
  import { getImage } from 'sailorcms/utils/files/index';

  const { data }: { data: PageData } = $props();

  // A page is built from blocks; each type below has its own layout
  const blocks = $derived((data.blocks ?? []) as any[]);
  const opensWithHero = $derived(blocks[0]?.blockType === 'hero');

  // Block file fields come as file ids, or as file objects with alt text and a title
  type SiteFile = string | { id: string; alt?: string | null; title?: string | null };
  const files = (value: unknown): Exclude<SiteFile, string>[] =>
    (Array.isArray(value) ? value : value ? [value] : [])
      .filter(Boolean)
      .map((file: SiteFile) => (typeof file === 'string' ? { id: file } : file));
</script>

<svelte:head>
  <!-- SEO meta tags from Sailor's SEO utilities -->
  {@html data.metaTags}
  {@html data.jsonLd}
</svelte:head>

<article class="page">
  {#if !opensWithHero}
    <header class="wrap page-head">
      <h1>{data.page.title}</h1>
      {#if data.page.excerpt}<p class="standfirst">{data.page.excerpt}</p>{/if}
    </header>
  {/if}

  {#each blocks as block, i (block.id ?? i)}
    {#if block.blockType === 'hero'}
      {@const background = files(block.background_image)[0]}
      {@const image = background
        ? getImage(background.id, {
            width: 1920,
            height: 1080,
            quality: 90,
            format: 'webp'
          })
        : ''}
      <section
        class={['hero', image && 'has-image']}
        style:--image={image ? `url('${image}')` : undefined}
      >
        <div class="wrap hero-inner">
          <svelte:element this={i === 0 ? 'h1' : 'h2'} class="hero-title">
            {block.title || data.page.title}
          </svelte:element>
          {#if block.subtitle}<p class="hero-subtitle">{block.subtitle}</p>{/if}
          {#if block.content}<div class="prose hero-body">{@html block.content}</div>{/if}
        </div>
      </section>
    {:else if block.blockType === 'rich_text'}
      <section class="wrap block">
        <div class="prose">{@html block.content}</div>
      </section>
    {:else if block.blockType === 'gallery'}
      <section class="wrap block">
        {#if block.title}<h2 class="block-title">{block.title}</h2>{/if}
        {#if files(block.images).length}
          <ul class="gallery">
            {#each files(block.images) as image, n (image.id ?? n)}
              {@const img = getImage(image.id, {
                widths: [400, 800],
                aspectRatio: 4 / 3,
                quality: 85,
                format: 'webp',
                sizes: '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw'
              })}
              <li>
                <figure>
                  <img
                    src={img.src}
                    srcset={img.srcset}
                    sizes={img.sizes}
                    alt={image.alt || ''}
                    loading="lazy"
                  />
                  {#if image.title}<figcaption>{image.title}</figcaption>{/if}
                </figure>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="empty">This gallery has no images yet.</p>
        {/if}
      </section>
    {:else if block.blockType === 'media_text'}
      <section class="wrap media-text block">
        {#if files(block.images).length}
          <div class="media">
            {#each files(block.images) as image, n (image.id ?? n)}
              {@const img = getImage(image.id, {
                widths: [600, 1200],
                aspectRatio: 3 / 2,
                quality: 90,
                format: 'webp',
                sizes: '(max-width: 1024px) 100vw, 50vw'
              })}
              <img
                src={img.src}
                srcset={img.srcset}
                sizes={img.sizes}
                alt={image.alt || ''}
                loading="lazy"
              />
            {/each}
          </div>
        {/if}
        <div class="media-copy">
          {#if block.title}<h2 class="block-title">{block.title}</h2>{/if}
          {#if block.subtitle}<p class="standfirst">{block.subtitle}</p>{/if}
          {#if block.content}<div class="prose">{@html block.content}</div>{/if}
        </div>
      </section>
    {/if}
  {:else}
    <div class="wrap">
      <p class="empty">This page has no content yet. Add blocks to it in the admin.</p>
    </div>
  {/each}
</article>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: clamp(2.5rem, 6vw, 4rem);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .block-title {
    font-size: var(--step-3);
    letter-spacing: -0.02em;
  }

  /* Hero: on the page's colours, or over its image with the harbour's navy behind the words */
  .hero {
    padding-block: clamp(3.5rem, 10vw, 7rem) clamp(2.5rem, 6vw, 4rem);
    border-bottom: 1px solid var(--line);
  }

  .hero.has-image {
    --ink: #f4f8fb;
    --muted: #d3e1ea;
    color: var(--ink);
    padding-block: clamp(6rem, 16vw, 11rem) clamp(2.5rem, 6vw, 4rem);
    background:
      linear-gradient(to top, rgb(19 40 61 / 0.88), rgb(19 40 61 / 0.25) 70%),
      var(--image) center / cover;
    border-bottom: 0;
  }

  .hero-inner {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .hero-title {
    font-size: var(--step-hero);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1;
    max-width: 16ch;
  }

  .hero-subtitle {
    font-size: var(--step-1);
    color: var(--muted);
    max-width: var(--read);
  }

  .hero-body {
    color: var(--muted);
  }

  .gallery {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 1.25rem;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
  }

  figure {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  figure img {
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: 0.6rem;
  }

  figcaption {
    font-size: var(--step--1);
    color: var(--muted);
  }

  .media-text {
    display: grid;
    gap: 2rem;
    align-items: center;
  }

  @media (min-width: 60rem) {
    .media-text {
      grid-template-columns: 1fr 1fr;
      gap: 4rem;
    }
  }

  .media {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .media img {
    width: 100%;
    border-radius: 0.6rem;
  }

  .media-copy {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
</style>
