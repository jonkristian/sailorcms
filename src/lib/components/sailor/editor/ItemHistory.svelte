<script lang="ts">
  import Clock from '@lucide/svelte/icons/clock';
  import { m } from '$sailor/i18n';
  import { formatRelativeTime } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';

  /**
   * When an item was created and last changed, and by whom when known. Stacked in a
   * sidebar, or on one line with `inline`.
   */
  let { item, inline = false }: { item?: Record<string, any> | null; inline?: boolean } = $props();

  const author = $derived(item?.author_name || item?.author_email);
  const editor = $derived(
    item?.last_modified_by !== item?.author &&
      (item?.last_modified_by_name || item?.last_modified_by_email)
  );
  const changed = $derived(
    !!item?.updated_at &&
      !!item?.created_at &&
      new Date(item.updated_at).getTime() !== new Date(item.created_at).getTime()
  );
</script>

{#snippet line(label: string, when: string, who?: string | false)}
  <div class="flex items-center gap-2 overflow-hidden text-xs whitespace-nowrap">
    <Clock class="text-muted-foreground size-3 shrink-0" />
    <div class="text-muted-foreground flex min-w-0 items-center gap-1">
      <span>{label}</span>
      <span class="text-foreground">{formatRelativeTime(when, getUserLocale())}</span>
      {#if who}
        <span>{m.common_by()}</span>
        <span class="text-foreground truncate font-medium">{who}</span>
      {/if}
    </div>
  </div>
{/snippet}

{#if item?.created_at}
  <div class={inline ? 'flex flex-wrap gap-x-6 gap-y-1' : 'flex flex-col gap-3'}>
    {@render line(m.common_created(), item.created_at, author)}
    {#if changed}{@render line(m.common_updated(), item.updated_at, editor)}{/if}
  </div>
{/if}
