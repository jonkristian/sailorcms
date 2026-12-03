<script lang="ts">
  import type { PageData } from './$types';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import { m } from '$sailor/i18n';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{m.globals_page_title()} - Sailor CMS</title>
</svelte:head>

<div class="container mx-auto flex flex-col gap-4 px-6 pb-10">
  <Header title={m.globals_page_title()} description={m.globals_page_description()} />

  <!-- One list, like Recovery: each global with what it's for -->
  <div class="bg-card ring-border divide-border divide-y rounded-xl ring-1">
    {#each data.globals as global (global.slug)}
      <a
        href="/sailor/globals/{global.slug}"
        class="hover:bg-muted/40 flex min-h-11.5 items-center gap-3 px-4 py-2.5 transition-colors first:rounded-t-xl last:rounded-b-xl"
      >
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="text-sm font-medium">{global.name.plural}</span>
          {#if global.description}
            <span class="text-muted-foreground truncate text-[13px]">{global.description}</span>
          {/if}
        </span>
        <ChevronRight class="text-muted-foreground size-4 shrink-0" />
      </a>
    {/each}
  </div>
</div>
