<script lang="ts">
  import { plainTitle } from 'sailorcms/core/content/display';
  import EmptyState from '../EmptyState.svelte';
  import Card from '../Card.svelte';
  import SegmentedControl, { type Segment } from '../SegmentedControl.svelte';
  import { uiPreference, setUiPreference } from '../ui-preferences.svelte';
  import { m } from '$sailor/i18n';
  import { timeAgo } from 'sailorcms/utils/ui/datetime';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import type { DashboardItem } from 'sailorcms/remote/dashboard.remote';
  import UserAvatar from '../UserAvatar.svelte';
  import DashboardSection from './DashboardSection.svelte';

  /** Recent changes by everyone, filterable to your own. */
  let { items, meId }: { items: DashboardItem[]; meId?: string | null } = $props();

  // Remembered per user, like the other views
  const filter = $derived(uiPreference('logbook_filter') ?? 'everyone');
  const filters: Segment<'everyone' | 'me'>[] = [
    { value: 'everyone', label: m.dashboard_logbook_everyone() },
    { value: 'me', label: m.dashboard_logbook_mine() }
  ];
  const shown = $derived(filter === 'me' ? items.filter((item) => item.user.id === meId) : items);
</script>

<DashboardSection title={m.dashboard_logbook_title()}>
  {#snippet aside()}
    <SegmentedControl
      label={m.dashboard_logbook_title()}
      options={filters}
      value={filter}
      onChange={(next) => setUiPreference('logbook_filter', next)}
    />
  {/snippet}
  <Card class="text-sm">
    {#if shown.length}
      <ol class="divide-border divide-y">
        {#each shown as item (item.href + item.id + item.updatedAt.getTime())}
          {const isMe = $derived(!!meId && item.user.id === meId)}
          <li class="flex items-center gap-3 px-4 py-3">
            <UserAvatar name={item.user.name} image={item.user.image} highlight={isMe} />
            <p class="min-w-0 flex-1">
              <span class="font-semibold">
                {isMe ? m.dashboard_logbook_you() : item.user.name || m.dashboard_logbook_someone()}
              </span>
              {item.created ? m.dashboard_logbook_created() : m.dashboard_logbook_edited()}
              <a href={item.href} class="text-primary-ink font-semibold hover:underline">
                {plainTitle(item.title)}
              </a>
              <span class="text-muted-foreground text-hint">{item.typeLabel}</span>
            </p>
            <span class="text-muted-foreground text-hint shrink-0">
              {timeAgo(item.updatedAt, getUserLocale())}
            </span>
          </li>
        {/each}
      </ol>
    {:else}
      <EmptyState inline text={m.dashboard_logbook_empty()} class="p-4" />
    {/if}
  </Card>
</DashboardSection>
