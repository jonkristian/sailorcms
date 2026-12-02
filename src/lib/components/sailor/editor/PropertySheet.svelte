<script lang="ts">
  import FieldRenderer from '../fields/FieldRenderer.svelte';
  import { m } from '$sailor/i18n';
  import { fieldLabel } from 'sailorcms/core/content/display';
  import { fieldIcon, isFilled, isWideField } from './field-icons';

  /**
   * Fields as a property sheet, for power editing: each one a row with its icon and label
   * on the left and the value on the right. Long text, media and lists take the full width.
   * Required fields that are still empty are flagged.
   */
  let {
    fields,
    values,
    onChange,
    entityType,
    titleValue
  }: {
    fields: [string, unknown][];
    values: Record<string, any>;
    onChange: (key: string, value: any) => void;
    entityType?: string;
    /** The item's title, which the slug field generates from. */
    titleValue?: string;
  } = $props();
</script>

<dl class="flex flex-col gap-1">
  {#each fields as [key, raw] (key)}
    {@const field = raw as Record<string, any>}
    {@const missing = field.required && !isFilled(values[key])}
    {#if isWideField(field)}
      <div class="py-2">
        <FieldRenderer
          {field}
          value={values[key]}
          fieldKey={key}
          {entityType}
          onChange={(value) => onChange(key, value)}
        />
      </div>
    {:else}
      {@const Icon = fieldIcon(key, field)}
      <div class="grid items-center gap-x-4 gap-y-1 py-0.5 sm:grid-cols-[10rem_1fr]">
        <dt
          class={[
            'flex items-center gap-2 text-[13px]',
            missing ? 'text-destructive font-medium' : 'text-muted-foreground'
          ]}
          title={missing ? m.editor_required_empty() : undefined}
        >
          <Icon class="size-4 shrink-0" />
          <span class="truncate">{fieldLabel(key, field)}</span>
        </dt>
        <dd class="min-w-0">
          <FieldRenderer
            field={{ ...field, showLabel: false }}
            value={values[key]}
            fieldKey={key}
            titleValue={key === 'slug' ? titleValue : null}
            {entityType}
            onChange={(value) => onChange(key, value)}
          />
        </dd>
      </div>
    {/if}
  {/each}
</dl>
