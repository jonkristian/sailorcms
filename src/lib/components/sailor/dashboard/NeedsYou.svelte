<script lang="ts" module>
  import type { Component } from 'svelte';

  /** Something that needs the user's attention, with the action that resolves it. */
  export type Need = {
    key: string;
    icon: Component;
    /** Errors and deadlines; others are reminders. */
    urgent?: boolean;
    title: string;
    detail?: string;
    action: string;
    href: string;
  };
</script>

<script lang="ts">
  import * as Card from 'sailorcms/components/ui/card/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import { m } from '$sailor/i18n';
  import DashboardSection from './DashboardSection.svelte';

  let { needs }: { needs: Need[] } = $props();
</script>

<DashboardSection
  title={m.dashboard_needs_title()}
  hint={needs.length ? m.dashboard_needs_hint({ count: needs.length }) : undefined}
>
  <Card.Root class="gap-0 py-0">
    {#if needs.length}
      <ul class="divide-border divide-y">
        {#each needs as need, i (need.key)}
          <li class="flex items-center gap-4 px-5 py-4">
            <span
              class={[
                'flex size-9 shrink-0 items-center justify-center rounded-lg',
                need.urgent ? 'bg-destructive-soft text-destructive' : 'bg-secondary text-primary'
              ]}
            >
              <need.icon class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="font-semibold">{need.title}</p>
              {#if need.detail}<p class="text-muted-foreground text-sm">{need.detail}</p>{/if}
            </div>
            <Button
              href={need.href}
              variant={i === 0 ? 'default' : 'outline'}
              class="shrink-0 font-semibold"
            >
              {need.action}
            </Button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-muted-foreground flex items-center gap-2 px-5 py-4">
        <CircleCheck class="text-success size-4" />{m.dashboard_needs_empty()}
      </p>
    {/if}
  </Card.Root>
</DashboardSection>
