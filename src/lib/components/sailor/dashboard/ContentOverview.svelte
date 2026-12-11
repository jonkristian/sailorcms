<script lang="ts">
  import LinkList from '../LinkList.svelte';
  import LinkRow from '../LinkRow.svelte';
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

<DashboardSection title={m.dashboard_content_title()}>
  <LinkList>
    {#each content as item (item.slug)}
      <LinkRow
        href={item.href}
        icon={getLucideIcon(item.icon) ?? FileText}
        label={item.label}
        meta={item.drafts
          ? `${item.total}, ${m.dashboard_content_drafts({ count: item.drafts })}`
          : `${item.total}`}
      />
    {/each}
    {#if globals.length}
      <LinkRow
        href="/sailor/globals"
        icon={Anchor}
        label={m.nav_globals()}
        meta={globals.map((g) => g.name).join(', ')}
      />
    {/if}
    {#if files}
      <LinkRow
        href="/sailor/media"
        icon={ImageIcon}
        label={m.nav_media_library()}
        meta={m.dashboard_files_count({ count: files.total })}
      />
    {/if}
  </LinkList>
</DashboardSection>
