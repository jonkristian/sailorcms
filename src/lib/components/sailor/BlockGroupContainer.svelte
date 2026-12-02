<script lang="ts">
  import * as Popover from 'sailorcms/components/ui/popover/index.js';
  import CountPill from './CountPill.svelte';
  import FieldRenderer from 'sailorcms/components/sailor/fields/FieldRenderer.svelte';
  import Settings2 from '@lucide/svelte/icons/settings-2';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import IconAction from './editor/IconAction.svelte';
  import { m } from '$sailor/i18n';
  import { blockGroupFields } from '$sailor/generated/block-groups';

  /**
   * A block group's header in the editor: its name and size, with settings and delete.
   * Drag the group by this row. Its blocks sit below, behind a bar (see the editor page).
   */
  let {
    group,
    dragAttributes = {},
    isDragging = false,
    childCount = 0,
    onConfigChange,
    onRemove
  }: {
    group: Record<string, any>;
    dragAttributes?: Record<string, any>;
    isDragging?: boolean;
    childCount?: number;
    onConfigChange: (patch: Record<string, any>) => void;
    onRemove: () => void;
  } = $props();

  // Settings fields are config-defined (settings.ts blocks.groups → generated).
  // The popover renders whatever the developer declared via FieldRenderer.
  const fieldEntries = $derived(Object.entries(blockGroupFields));

  function patch(key: string, value: any) {
    onConfigChange({ [key]: value });
  }
</script>

<div class={['flex items-center gap-2 pl-1', isDragging && 'opacity-60']} {...dragAttributes}>
  <span class="text-muted-foreground flex items-center gap-1.5 text-sm font-semibold">
    {m.block_group_label()}
    <CountPill
      count={childCount}
      title={m.block_group_child_count({ count: childCount })}
      class="bg-muted text-xs"
    />
  </span>

  <div class="ml-auto flex items-center">
    {#if fieldEntries.length > 0}
      <Popover.Root>
        <Popover.Trigger>
          {#snippet child({ props })}
            <IconAction icon={Settings2} label={m.block_group_settings_aria()} {...props} />
          {/snippet}
        </Popover.Trigger>
        <Popover.Content class="w-80 p-3" align="end">
          <div class="flex flex-col gap-3">
            <p class="text-sm font-medium">{m.block_group_settings_title()}</p>
            {#each fieldEntries as [key, field] (key)}
              <div class="flex flex-col gap-1.5">
                <span class="text-muted-foreground text-xs">{field.label || key}</span>
                <FieldRenderer
                  field={{ ...field, showLabel: false }}
                  fieldKey={key}
                  value={group[key]}
                  onChange={(v) => patch(key, v)}
                />
              </div>
            {/each}
          </div>
        </Popover.Content>
      </Popover.Root>
    {/if}
    <IconAction icon={Trash2} label={m.block_group_delete_aria()} onclick={onRemove} />
  </div>
</div>

{#if childCount === 0}
  <p class="border-muted-foreground/40 text-muted-foreground border-l-2 py-4 pl-4 text-sm">
    {m.block_group_empty_hint()}
  </p>
{/if}
