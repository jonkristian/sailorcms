<script lang="ts">
  import * as Card from 'sailorcms/components/ui/card/index.js';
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
          <Card.Root
            class="group-hover:ring-primary group-focus-visible:ring-primary h-full gap-1 px-4 group-hover:ring-2 group-focus-visible:ring-2"
          >
            <p class="text-muted-foreground text-xs font-semibold">{item.typeLabel}</p>
            <p class="truncate font-semibold">{item.title}</p>
            <p class="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
              {#if item.status}<StatusDot status={item.status} />{/if}
              <span>{timeAgo(item.updatedAt, getUserLocale())}</span>
            </p>
          </Card.Root>
        </a>
      {/each}
    </div>
  {:else}
    <p class="text-muted-foreground text-sm">{m.dashboard_resume_empty()}</p>
  {/if}
</DashboardSection>
