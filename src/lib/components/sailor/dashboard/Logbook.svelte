<script lang="ts">
  import { plainTitle } from 'sailorcms/core/content/display';
  import EmptyState from '../EmptyState.svelte';
  import Card from '../Card.svelte';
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
  <Card class="text-sm">
    {#if shown.length}
      <ol class="divide-border divide-y">
        {#each shown as item (item.href + item.id + item.updatedAt.getTime())}
          {@const isMe = !!meId && item.user.id === meId}
          <li class="flex items-center gap-3 px-4 py-3">
            <UserAvatar name={item.user.name} image={item.user.image} highlight={isMe} />
            <p class="min-w-0 flex-1">
              <span class="font-semibold">
                {isMe ? m.dashboard_logbook_you() : item.user.name || m.dashboard_logbook_someone()}
              </span>
              {item.created ? m.dashboard_logbook_created() : m.dashboard_logbook_edited()}
              <a href={item.href} class="text-primary-ink font-semibold hover:underline">{plainTitle(item.title)}</a
              >
              <span class="text-muted-foreground text-hint">{item.typeLabel}</span>
            </p>
            <span class="text-muted-foreground text-hint shrink-0"
              >{timeAgo(item.updatedAt, getUserLocale())}</span
            >
          </li>
        {/each}
      </ol>
    {:else}
      <EmptyState inline text={m.dashboard_logbook_empty()} class="p-4" />
    {/if}
  </Card>
</DashboardSection>
