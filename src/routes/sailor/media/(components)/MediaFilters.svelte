<script lang="ts">
  import NavItem from 'sailorcms/components/sailor/nav/NavItem.svelte';
  import NavGroup from 'sailorcms/components/sailor/nav/NavGroup.svelte';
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

<nav class="flex flex-col gap-6" aria-label={m.media_filters()}>
  <NavGroup title={m.media_filter_type_label()}>
    {#each types as type (type.value)}
      <NavItem
        href={withParams(page.url, { type: type.value })}
        current={filters.type === type.value}
        icon={type.icon}
        label={type.label}
        count={type.count}
      />
    {/each}
  </NavGroup>

  <NavGroup title={m.media_filter_fix()}>
    {#each fixes as fix (fix.value)}
      {const current = $derived(filters.fix === fix.value)}
      <NavItem
        href={withParams(page.url, { fix: current ? null : fix.value })}
        {current}
        icon={fix.icon}
        label={fix.label}
        count={fix.count}
        tone={fix.alert && fix.count ? 'warning' : 'muted'}
        title={fix.title}
      />
    {/each}
  </NavGroup>

  {#if tags.length}
    <NavGroup title={m.media_filter_tags_label()}>
      {#each shownTags as tag (tag.name)}
        <NavItem
          href={tagHref(tag.name)}
          current={filters.tags.includes(tag.name)}
          icon={Tag}
          label={tag.name}
          count={tag.count}
        />
      {/each}
      {#if tags.length > SHOWN}
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground text-hint p-2 text-left font-semibold"
          onclick={() => (allTags = !allTags)}
        >
          {allTags ? m.media_tags_fewer() : m.media_tags_all({ count: tags.length })}
        </button>
      {/if}
    </NavGroup>
  {/if}
</nav>
