<script lang="ts">
  import type { Component } from 'svelte';
  import * as Card from 'sailorcms/components/ui/card/index.js';
  import FileText from '@lucide/svelte/icons/file-text';
  import Anchor from '@lucide/svelte/icons/anchor';
  import ImageIcon from '@lucide/svelte/icons/image';
  import { m } from '$sailor/i18n';
  import { getLucideIcon } from 'sailorcms/core/ui/lucide-icon';
  import type { DashboardData } from 'sailorcms/remote/dashboard.remote';
  import DashboardSection from './DashboardSection.svelte';

  /** Where content lives: each collection with its counts, then globals and media. */
  let {
    content,
    globals = [],
    files
  }: {
    content: DashboardData['content'];
    globals?: { name: string; href: string }[];
    files?: { total: number } | null;
  } = $props();
</script>

{#snippet row(href: string, Icon: Component<any>, label: string, meta: string)}
  <li>
    <a {href} class="hover:bg-muted flex items-center gap-3 rounded-lg px-3 py-2.5">
      <Icon class="text-muted-foreground size-4 shrink-0" />
      <span class="font-semibold">{label}</span>
      <span class="text-muted-foreground ml-auto truncate text-sm">{meta}</span>
    </a>
  </li>
{/snippet}

<DashboardSection title={m.dashboard_content_title()}>
  <Card.Root class="gap-0 p-2">
    <ul class="flex flex-col">
      {#each content as item (item.slug)}
        {@render row(
          item.href,
          getLucideIcon(item.icon) ?? FileText,
          item.label,
          item.drafts ? `${item.total}, ${m.dashboard_content_drafts({ count: item.drafts })}` : `${item.total}`
        )}
      {/each}
      {#if content.length && (globals.length || files)}
        <li class="border-border mx-3 my-1 border-t" aria-hidden="true"></li>
      {/if}
      {#if globals.length}
        {@render row('/sailor/globals', Anchor, m.nav_globals(), globals.map((g) => g.name).join(', '))}
      {/if}
      {#if files}
        {@render row('/sailor/media', ImageIcon, m.nav_media_library(), m.dashboard_files_count({ count: files.total }))}
      {/if}
    </ul>
  </Card.Root>
</DashboardSection>
