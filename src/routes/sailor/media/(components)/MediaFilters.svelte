<script lang="ts">
  import type { Component } from 'svelte';
  import { page } from '$app/state';
  import Layers from '@lucide/svelte/icons/layers';
  import Image from '@lucide/svelte/icons/image';
  import Video from '@lucide/svelte/icons/video';
  import FileText from '@lucide/svelte/icons/file-text';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Unlink from '@lucide/svelte/icons/unlink';
  import Weight from '@lucide/svelte/icons/weight';
  import Tag from '@lucide/svelte/icons/tag';
  import { m } from '$sailor/i18n';
  import { withParams } from 'sailorcms/core/ui/url-params';
  import { countUnusedFiles } from 'sailorcms/remote/files.remote.js';

  /**
   * The media library's filters, one click each: by type, things to fix, and tags.
   * Type and fix pick one; tags add up.
   */
  let {
    counts,
    tags,
    filters
  }: {
    counts: Record<'all' | 'image' | 'video' | 'document' | 'noAlt' | 'large', number>;
    tags: { name: string; count: number }[];
    filters: { type: string; fix: string; tags: string[] };
  } = $props();

  const unused = countUnusedFiles();
  const SHOWN = 6;
  let allTags = $state(false);

  const types = $derived([
    { value: '', label: m.media_filter_everything(), icon: Layers, count: counts.all },
    { value: 'image', label: m.media_filter_type_image(), icon: Image, count: counts.image },
    { value: 'video', label: m.media_filter_type_video(), icon: Video, count: counts.video },
    {
      value: 'document',
      label: m.media_filter_type_document(),
      icon: FileText,
      count: counts.document
    }
  ]);

  const fixes = $derived([
    { value: 'alt', label: m.media_fix_alt(), icon: EyeOff, count: counts.noAlt, alert: true },
    {
      value: 'unused',
      label: m.media_fix_unused(),
      icon: Unlink,
      count: unused.current,
      title: m.media_fix_unused_title()
    },
    { value: 'large', label: m.media_fix_large(), icon: Weight, count: counts.large }
  ]);

  const shownTags = $derived(allTags ? tags : tags.slice(0, SHOWN));

  function tagHref(name: string) {
    const on = filters.tags.includes(name);
    const next = on ? filters.tags.filter((tag) => tag !== name) : [...filters.tags, name];
    return withParams(page.url, { tags: next.join(',') });
  }
</script>

{#snippet option(
  href: string,
  current: boolean,
  Icon: Component,
  label: string,
  count: number | undefined,
  alert = false,
  title?: string
)}
  <a
    {href}
    {title}
    aria-current={current ? 'page' : undefined}
    class="hover:bg-muted aria-[current=page]:bg-secondary flex items-center gap-2 rounded-md px-2 py-1.5 text-sm aria-[current=page]:font-semibold"
  >
    <Icon
      class={['size-4 shrink-0', alert && count ? 'text-destructive' : 'text-muted-foreground']}
    />
    <span class="min-w-0 flex-1 truncate">{label}</span>
    {#if count !== undefined}
      <span
        class={[
          'text-xs tabular-nums',
          alert && count ? 'text-destructive font-semibold' : 'text-muted-foreground'
        ]}
      >
        {count}
      </span>
    {/if}
  </a>
{/snippet}

<nav class="flex flex-col gap-6" aria-label={m.media_filters()}>
  <div class="flex flex-col gap-0.5">
    <h2 class="px-2 pb-1 text-sm font-semibold">{m.media_filter_type_label()}</h2>
    {#each types as type (type.value)}
      {@render option(
        withParams(page.url, { type: type.value }),
        filters.type === type.value,
        type.icon,
        type.label,
        type.count
      )}
    {/each}
  </div>

  <div class="flex flex-col gap-0.5">
    <h2 class="px-2 pb-1 text-sm font-semibold">{m.media_filter_fix()}</h2>
    {#each fixes as fix (fix.value)}
      {@const current = filters.fix === fix.value}
      {@render option(
        withParams(page.url, { fix: current ? null : fix.value }),
        current,
        fix.icon,
        fix.label,
        fix.count,
        fix.alert,
        fix.title
      )}
    {/each}
  </div>

  {#if tags.length}
    <div class="flex flex-col gap-0.5">
      <h2 class="px-2 pb-1 text-sm font-semibold">{m.media_filter_tags_label()}</h2>
      {#each shownTags as tag (tag.name)}
        {@render option(
          tagHref(tag.name),
          filters.tags.includes(tag.name),
          Tag,
          tag.name,
          tag.count
        )}
      {/each}
      {#if tags.length > SHOWN}
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground px-2 py-1 text-left text-sm font-semibold"
          onclick={() => (allTags = !allTags)}
        >
          {allTags ? m.media_tags_fewer() : m.media_tags_all({ count: tags.length })}
        </button>
      {/if}
    </div>
  {/if}
</nav>
