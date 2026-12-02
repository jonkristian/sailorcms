<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * A part of a settings page: its title, a muted line of figures beside it (`meta`), what
   * it's for (`description`), then its content.
   */
  let {
    title,
    meta,
    description,
    children
  }: { title?: string; meta?: string; description?: string; children: Snippet } = $props();
</script>

<section class="flex flex-col gap-3">
  {#if title || description}
    <div class="flex flex-col gap-0.5">
      {#if title}
        <div class="flex flex-wrap items-baseline gap-x-3">
          <h3 class="font-bold">{title}</h3>
          {#if meta}<span class="text-muted-foreground text-[13px]">{meta}</span>{/if}
        </div>
      {/if}
      {#if description}<p class="text-muted-foreground text-[13px]">{description}</p>{/if}
    </div>
  {/if}
  {@render children()}
</section>
