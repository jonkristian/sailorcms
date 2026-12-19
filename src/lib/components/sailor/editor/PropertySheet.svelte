<script lang="ts">
  import type { Snippet } from 'svelte';
  import FieldRenderer from '../fields/FieldRenderer.svelte';
  import SheetRow from './SheetRow.svelte';
  import { m } from '$sailor/i18n';
  import { adminFieldLabel } from 'sailorcms/core/ui/field-text';
  import { fieldIcon, isFilled, isWideField } from './field-icons';

  /**
   * Fields as a property sheet, for Compact: every field labelled the same way, an
   * icon and a muted label, beside its value or above it for long text, media and lists.
   * Hints sit under the value. Required fields that are still empty are flagged.
   * `children` adds more rows in the same style, e.g. the home page switch.
   */
  let {
    fields,
    values,
    onChange,
    entityType,
    titleValue,
    children
  }: {
    fields: [string, unknown][];
    values: Record<string, any>;
    onChange: (key: string, value: any) => void;
    entityType?: string;
    /** The item's title, which the slug field generates from. */
    titleValue?: string;
    children?: Snippet;
  } = $props();
</script>

{#snippet value(key: string, field: Record<string, any>)}
  <FieldRenderer
    field={{ ...field, showLabel: false }}
    value={values[key]}
    fieldKey={key}
    titleValue={key === 'slug' ? titleValue : null}
    {entityType}
    hintBelow
    onChange={(next) => onChange(key, next)}
  />
{/snippet}

<!-- One label column for every row, as wide as the longest label (up to 12rem), so values
     share an edge close to their labels. In a narrow card the labels go above instead -->
<div class="@container/sheet">
  <dl
    class="grid grid-cols-1 gap-x-4 gap-y-3 @lg/sheet:grid-cols-[fit-content(12rem)_minmax(0,1fr)]"
  >
    {#each fields as [key, raw] (key)}
      {const field = $derived(raw as Record<string, any>)}
      {#if field.showLabel === false}
        <!-- The template asked for no label, e.g. the page's main rich text -->
        <div class="col-span-full">{@render value(key, field)}</div>
      {:else}
        <SheetRow
          icon={fieldIcon(key, field)}
          label={adminFieldLabel(key, field)}
          wide={isWideField(field)}
          missing={field.required && !isFilled(values[key])}
          missingTitle={m.editor_required_empty()}
        >
          {@render value(key, field)}
        </SheetRow>
      {/if}
    {/each}
    {@render children?.()}
  </dl>
</div>
