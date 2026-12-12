<script lang="ts">
  import { plainTitle } from 'sailorcms/core/content/display';
  import EmptyState from '../EmptyState.svelte';
  import Card from '../Card.svelte';
  import { m } from '$sailor/i18n';
  import { timeAgo } from 'sailorcms/utils/ui/datetime';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import type { DashboardItem } from 'sailorcms/remote/dashboard.remote';
  import StatusDot from '../StatusDot.svelte';
  import DashboardSection from './DashboardSection.svelte';

  /** The signed-in user's most recent edits, to jump back into. */
  let { items }: { items: DashboardItem[] } = $props();
</script>

<DashboardSection title={m.dashboard_resume_title()}>
  {#if items.length}
    <div class="grid gap-3 sm:grid-cols-3">
      {#each items as item (item.href + item.id)}
        <a href={item.href} class="group rounded-xl outline-none">
          <Card
            class="group-hover:ring-primary group-focus-visible:ring-primary flex h-full flex-col gap-1 p-4 text-sm group-hover:ring-2 group-focus-visible:ring-2"
          >
            <p class="text-muted-foreground text-hint">{item.typeLabel}</p>
            <p class="truncate font-semibold">{plainTitle(item.title)}</p>
            <p class="text-muted-foreground text-hint flex flex-wrap items-center gap-x-2">
              {#if item.status}<StatusDot status={item.status} />{/if}
              <span>{timeAgo(item.updatedAt, getUserLocale())}</span>
            </p>
          </Card>
        </a>
      {/each}
    </div>
  {:else}
    <EmptyState inline text={m.dashboard_resume_empty()} />
  {/if}
</DashboardSection>
