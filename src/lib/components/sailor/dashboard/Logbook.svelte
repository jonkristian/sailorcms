<script lang="ts">
  import * as Card from 'sailorcms/components/ui/card/index.js';
  import * as Tabs from 'sailorcms/components/ui/tabs/index.js';
  import { m } from '$sailor/i18n';
  import { timeAgo } from 'sailorcms/utils/ui/datetime';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import type { DashboardItem } from 'sailorcms/remote/dashboard.remote';
  import UserAvatar from '../UserAvatar.svelte';
  import DashboardSection from './DashboardSection.svelte';

  /** Recent changes by everyone, filterable to your own. */
  let { items, meId }: { items: DashboardItem[]; meId?: string | null } = $props();

  let filter = $state<'everyone' | 'me'>('everyone');
  const shown = $derived(filter === 'me' ? items.filter((item) => item.user.id === meId) : items);
</script>

<DashboardSection title={m.dashboard_logbook_title()}>
  {#snippet aside()}
    <Tabs.Root bind:value={filter}>
      <Tabs.List>
        <Tabs.Trigger value="everyone">{m.dashboard_logbook_everyone()}</Tabs.Trigger>
        <Tabs.Trigger value="me">{m.dashboard_logbook_mine()}</Tabs.Trigger>
      </Tabs.List>
    </Tabs.Root>
  {/snippet}
  <Card.Root class="gap-0 px-5 py-1">
    {#if shown.length}
      <ol>
        {#each shown as item (item.href + item.id + item.updatedAt.getTime())}
          {@const isMe = !!meId && item.user.id === meId}
          <li class="border-border flex items-center gap-3 border-b py-3 last:border-b-0">
            <UserAvatar name={item.user.name} image={item.user.image} highlight={isMe} />
            <p class="min-w-0 flex-1">
              <span class="font-semibold">
                {isMe ? m.dashboard_logbook_you() : item.user.name || m.dashboard_logbook_someone()}
              </span>
              {item.created ? m.dashboard_logbook_created() : m.dashboard_logbook_edited()}
              <a href={item.href} class="text-primary font-semibold hover:underline">{item.title}</a>
              <span class="text-muted-foreground text-sm">{item.typeLabel}</span>
            </p>
            <span class="text-muted-foreground shrink-0 text-sm">{timeAgo(item.updatedAt, getUserLocale())}</span>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="text-muted-foreground py-3 text-sm">{m.dashboard_logbook_empty()}</p>
    {/if}
  </Card.Root>
</DashboardSection>
