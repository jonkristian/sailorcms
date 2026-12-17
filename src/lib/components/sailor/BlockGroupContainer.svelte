<script lang="ts">
  import CountPill from './CountPill.svelte';
  import FieldRenderer from 'sailorcms/components/sailor/fields/FieldRenderer.svelte';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Plus from '@lucide/svelte/icons/plus';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import AddTile from './AddTile.svelte';
  import IconAction from './editor/IconAction.svelte';
  import SettingsPopover from './editor/SettingsPopover.svelte';
  import AnchorField from './editor/AnchorField.svelte';
  import AudiencesField from './editor/AudiencesField.svelte';
  import { audienceLabels, getAudienceConfig } from 'sailorcms/core/settings/audiences';
  import TagChip from './TagChip.svelte';
  import { m } from '$sailor/i18n';
  import { blockGroupFields } from '$sailor/generated/block-groups';

  /**
   * A block group's header in the editor: its name and size, with settings and delete.
   * Drag the group by this row, or by its grip on touch screens. Its blocks sit below, behind a bar (see the editor page).
   */
  let {
    group,
    dragAttributes = {},
    touchHandle,
    isDragging = false,
    childCount = 0,
    onConfigChange,
    onRemove,
    onAdd
  }: {
    group: Record<string, any>;
    dragAttributes?: Record<string, any>;
    /** Pointer handlers for dragging by touch, spread on the grip. */
    touchHandle?: Record<string, any>;
    isDragging?: boolean;
    childCount?: number;
    onConfigChange: (patch: Record<string, any>) => void;
    onRemove: () => void;
    /** Add a block into the group, offered while it's empty. */
    onAdd?: () => void;
  } = $props();

  const audienceConfig = getAudienceConfig();

  // Settings fields are config-defined (settings.ts blocks.groups → generated).
  // The popover renders whatever the developer declared via FieldRenderer.
  const fieldEntries = $derived(Object.entries(blockGroupFields));

  function patch(key: string, value: any) {
    onConfigChange({ [key]: value });
  }
</script>

<div class={['flex items-center gap-2 pl-1', isDragging && 'opacity-60']} {...dragAttributes}>
  {#if touchHandle}
    <span
      aria-hidden="true"
      class="text-muted-foreground -my-2 hidden h-10 w-6 shrink-0 touch-none items-center justify-center pointer-coarse:flex"
      {...touchHandle}
    >
      <GripVertical class="size-4" />
    </span>
  {/if}
  <span class="text-muted-foreground text-hint flex items-center gap-2 font-semibold">
    {m.block_group_label()}
    <CountPill count={childCount} title={m.block_group_child_count({ count: childCount })} />
  </span>
  {#each audienceLabels(audienceConfig, group.audiences) as audience (audience)}
    <TagChip>{audience}</TagChip>
  {/each}

  <div class="ml-auto flex items-center">
    <SettingsPopover title={m.block_group_settings_title()}>
      <AnchorField value={group.anchor} onChange={(anchor) => patch('anchor', anchor)} />
      {#if audienceConfig}
        <AudiencesField
          config={audienceConfig}
          value={group.audiences}
          onChange={(audiences) => patch('audiences', audiences)}
        />
      {/if}
      {#each fieldEntries as [key, field] (key)}
        <div class="flex flex-col gap-2">
          <span class="text-muted-foreground text-xs">{field.label || key}</span>
          <FieldRenderer
            field={{ ...field, showLabel: false }}
            fieldKey={key}
            value={group[key]}
            onChange={(v) => patch(key, v)}
          />
        </div>
      {/each}
    </SettingsPopover>
    <IconAction icon={Trash2} label={m.block_group_delete_aria()} onclick={onRemove} />
  </div>
</div>

{#if childCount === 0}
  <div class="border-muted-foreground/40 flex flex-col gap-3 border-l-2 pl-4">
    {#if onAdd}
      <AddTile icon={Plus} label={m.editor_blocks_add_button()} onclick={onAdd} />
    {/if}
    <p class="text-muted-foreground text-hint">{m.block_group_empty_hint()}</p>
  </div>
{/if}
