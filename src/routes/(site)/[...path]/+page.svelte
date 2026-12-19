<script lang="ts">
  import type { PageData } from './$types';
  import { getImage } from 'sailorcms/utils/files/index';
  import { edit } from 'sailorcms/utils/edit';

  const { data }: { data: PageData } = $props();

  // A page is built from blocks; each type below has its own layout
  const blocks = $derived(data.blocks ?? []);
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

<article class="page" {...edit(data.page)}>
  {#if !opensWithHero}
    <header class="wrap page-head">
      <h1 {...edit(data.page, 'title')}>{data.page.title}</h1>
      {#if data.page.excerpt}<p class="standfirst" {...edit(data.page, 'excerpt')}>
          {data.page.excerpt}
        </p>{/if}
    </header>
  {/if}

  {#each blocks as block, i (block.id ?? i)}
    {#if block.blockType === 'hero'}
      {const background = $derived(files(block.background_image)[0])}
      {const image = $derived(
        background
          ? getImage(background, {
              widths: [1920],
              aspectRatio: 16 / 9,
              quality: 90,
              format: 'webp'
            }).src
          : ''
      )}
      <!-- A click on the hero outside its text picks the background image -->
      <section
        class={['hero', image && 'has-image']}
        style:--image={image ? `url('${image}')` : undefined}
        {...edit(block)}
        {...edit(block, 'background_image')}
      >
        <div class="wrap hero-inner">
          <svelte:element
            this={i === 0 ? 'h1' : 'h2'}
            class="hero-title"
            {...edit(block, 'title', { placeholder: data.page.title })}
          >
            {block.title || data.page.title}
          </svelte:element>
          {#if block.subtitle}<p class="hero-subtitle" {...edit(block, 'subtitle')}>
              {@html block.subtitle}
            </p>{/if}
          {#if block.content}<div class="prose hero-body" {...edit(block, 'content')}>
              {@html block.content}
            </div>{/if}
        </div>
      </section>
    {:else if block.blockType === 'rich_text'}
      <section class="wrap block" {...edit(block)}>
        <div class="prose" {...edit(block, 'content')}>{@html block.content}</div>
      </section>
    {:else if block.blockType === 'gallery'}
      <section class="wrap block" {...edit(block)}>
        {#if block.title}<h2 class="block-title" {...edit(block, 'title')}>{block.title}</h2>{/if}
        {#if files(block.images).length}
          <ul class="gallery" {...edit(block, 'images')}>
            {#each files(block.images) as image, n (image.id ?? n)}
              {const img = $derived(
                getImage(image, {
                  widths: [400, 800],
                  aspectRatio: 4 / 3,
                  quality: 85,
                  format: 'webp',
                  sizes: '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw'
                })
              )}
              <li {...edit(block, 'images', { item: image })}>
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
          <p class="empty" {...edit(block, 'images')}>This gallery has no images yet.</p>
        {/if}
      </section>
    {:else if block.blockType === 'media_text'}
      <section
        class={['wrap media-text block', block.image_position === 'right' && 'image-right']}
        {...edit(block)}
      >
        {#if files(block.image).length}
          <div class="media" {...edit(block, 'image')}>
            {#each files(block.image) as image, n (image.id ?? n)}
              {const img = $derived(
                getImage(image, {
                  widths: [600, 1200],
                  aspectRatio: 3 / 2,
                  quality: 90,
                  format: 'webp',
                  sizes: '(max-width: 1024px) 100vw, 50vw'
                })
              )}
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
          {#if block.title}<h2 class="block-title" {...edit(block, 'title')}>{block.title}</h2>{/if}
          {#if block.subtitle}<p class="standfirst" {...edit(block, 'subtitle')}>
              {block.subtitle}
            </p>{/if}
          {#if block.content}<div class="prose" {...edit(block, 'content')}>
              {@html block.content}
            </div>{/if}
        </div>
      </section>
    {:else if block.blockType === 'features'}
      <section class="wrap block" {...edit(block)}>
        <h2 class="block-title" {...edit(block, 'title')}>{block.title}</h2>
        {#if block.subtitle}<p class="standfirst" {...edit(block, 'subtitle')}>
            {block.subtitle}
          </p>{/if}
        <!-- Each feature is a row of the block's array, edited in place like the block -->
        <ul class="features">
          {#each block.features as feature (feature.id)}
            <li class="feature" {...edit(feature)}>
              <h3 {...edit(feature, 'title')}>{feature.title}</h3>
              {#if feature.subtitle}<p class="feature-subtitle" {...edit(feature, 'subtitle')}>
                  {feature.subtitle}
                </p>{/if}
              <p {...edit(feature, 'content')}>{feature.content}</p>
            </li>
          {/each}
        </ul>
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

  .image-right .media {
    order: 1;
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

  .features {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 1.25rem;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  }

  .feature {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1.25rem;
    border: 1px solid var(--line);
    border-radius: 0.6rem;
  }

  .feature h3 {
    font-size: var(--step-1);
  }

  .feature-subtitle {
    color: var(--muted);
  }

  .media-copy {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
</style>
