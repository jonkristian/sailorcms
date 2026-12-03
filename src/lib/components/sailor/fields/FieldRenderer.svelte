<script lang="ts">
  import { fieldLabel } from 'sailorcms/core/content/display';
  const {
    field,
    value,
    onChange,
    fieldKey,
    titleValue = null,
    variant = 'default',
    currentItemId = null,
    entityType = null,
    readonly = false,
    mode = 'edit'
  }: {
    field: Record<string, any>;
    value: any;
    onChange: (value: any) => void;
    fieldKey: string;
    titleValue?: string | null;
    variant?: 'default' | 'main' | 'sidebar';
    currentItemId?: string | null;
    entityType?: string | null; // e.g., 'collection_posts', 'global_faq'
    readonly?: boolean;
    mode?: 'edit' | 'read';
  } = $props();

  import { Input } from 'sailorcms/components/ui/input/index.js';
  import * as InputGroup from 'sailorcms/components/ui/input-group/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import { RefreshCw } from '@lucide/svelte';
  import { slugify } from 'sailorcms/core/utils/common';
  import { toast } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { getUniqueSlug } from 'sailorcms/remote/collections.remote.js';
  import ArrayField from './ArrayField.svelte';
  import ReadField from './ReadField.svelte';
  import BooleanField from './BooleanField.svelte';
  import DateField from './DateField.svelte';
  import SelectField from './SelectField.svelte';
  import ColorField from './ColorField.svelte';
  import TextField from './TextField.svelte';
  import TextareaField from './TextareaField.svelte';
  import RelationField from './RelationField.svelte';
  import RelationBrowserField from './RelationBrowserField.svelte';
  import ReverseRelationField from './ReverseRelationField.svelte';
  import FileField from './FileField.svelte';
  import TagsInput from './TagsInput.svelte';
  import { formatDetailedDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';

  // The label names the control: simple fields take `inputId` on their input,
  // composite ones (arrays, files, rich text, relation lists) are a group
  // labelled by it. A description is announced with the field.
  const uid = $props.id();
  const inputId = `${uid}-input`;
  const labelId = `${uid}-label`;
  const descriptionId = `${uid}-description`;
  const description = $derived(
    typeof field.description === 'string' && field.description.trim() ? field.description : null
  );
  const describedBy = $derived(description ? descriptionId : undefined);
  const composite = $derived(
    field.type === 'array' ||
      field.type === 'file' ||
      field.type === 'wysiwyg' ||
      field.type === 'reverse' ||
      (field.type === 'relation' && field.relation?.type === 'many-to-many')
  );

  const showingValue = $derived(field.readonly === false ? false : readonly || field.readonly);

  const wysiwygModule = $derived(field.type === 'wysiwyg' ? import('./WysiwygField.svelte') : null);

  function updateValue(newValue: any) {
    if (!readonly) {
      onChange(newValue);
    }
  }

  // Check if this is a slug field
  let isSlugField = $derived(fieldKey === 'slug' || field.title?.toLowerCase().includes('slug'));

  // Function to generate slug from title
  async function generateSlugFromTitle() {
    if (!titleValue) {
      toast.info(m.toast_slug_needs_title());
      return;
    }

    const base = slugify(titleValue, {
      lowercase: true,
      removeStopWords: false,
      maxLength: 60
    });

    let finalSlug = base;
    if (entityType) {
      try {
        const result = await getUniqueSlug({
          entityType,
          slug: base,
          excludeId: currentItemId
        });
        if (result.success && result.slug) finalSlug = result.slug;
      } catch (err) {
        console.warn('Slug uniqueness check failed, using base slug', err);
      }
    }

    updateValue(finalSlug);
    toast.success(finalSlug === base ? m.toast_slug_generated() : m.toast_slug_generated_unique());
  }

  async function normalizeSlugOnBlur(e: FocusEvent) {
    const raw = (e.target as HTMLInputElement).value;
    if (!raw) return;
    const base = slugify(raw);
    if (!base) return;

    let finalSlug = base;
    if (entityType) {
      try {
        const result = await getUniqueSlug({
          entityType,
          slug: base,
          excludeId: currentItemId
        });
        if (result.success && result.slug) finalSlug = result.slug;
      } catch (err) {
        console.warn('Slug uniqueness check failed, using base slug', err);
      }
    }

    if (finalSlug !== raw) updateValue(finalSlug);
  }
</script>

{#if mode === 'read'}
  <ReadField {field} {value} {fieldKey} variant={variant === 'sidebar' ? 'sidebar' : 'default'} />
{:else}
  <div
    class="flex flex-col gap-2"
    role={composite ? 'group' : undefined}
    aria-labelledby={composite ? labelId : undefined}
    aria-describedby={composite ? describedBy : undefined}
  >
    {#if field.showLabel !== false || description}
      <div class={['flex flex-col gap-0.5', variant === 'main' && 'mb-1']}>
        {#if field.showLabel !== false}
          <Label
            id={labelId}
            for={composite || showingValue ? undefined : inputId}
            class={variant === 'main' ? 'text-lg font-semibold' : ''}
          >
            {fieldLabel(fieldKey, field)}
            {#if field.required}
              <span class="text-red-500">*</span>
            {/if}
          </Label>
        {/if}
        {#if description}
          <p id={descriptionId} class="text-muted-foreground text-[13px]">{description}</p>
        {/if}
      </div>
    {/if}

    {#if showingValue}
      <!-- Read-only display mode -->
      <div class="space-y-1 text-sm">
        {#if field.type === 'boolean'}
          <div class="bg-input-bg inline-flex items-center gap-2 rounded-lg px-3 py-2">
            <span class="h-3 w-3 rounded-full {value ? 'bg-green-500' : 'bg-muted-foreground/40'}"
            ></span>
            <span class="font-medium">{value ? m.common_yes() : m.common_no()}</span>
          </div>
        {:else if field.type === 'select'}
          <div class="bg-input-bg rounded-lg px-3 py-2 font-medium">
            {field.options?.find((opt: any) => opt.value === value)?.label || value || '-'}
          </div>
        {:else if field.type === 'tags'}
          {#if Array.isArray(value) && value.length > 0}
            <div class="bg-input-bg rounded-lg px-3 py-2">
              <div class="flex flex-wrap gap-1">
                {#each value as tag, i (tag.id ?? tag.name ?? i)}
                  <span
                    class="bg-background text-foreground rounded-full border px-2 py-1 text-xs shadow-sm"
                    >{tag.name || tag}</span
                  >
                {/each}
              </div>
            </div>
          {:else}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 italic">
              {m.field_no_tags()}
            </div>
          {/if}
        {:else if field.type === 'email'}
          {#if value}
            <div class="bg-input-bg rounded-lg px-3 py-2">
              <a
                href="mailto:{value}"
                class="text-foreground hover:text-primary font-medium underline-offset-4 transition-colors hover:underline"
                >{value}</a
              >
            </div>
          {:else}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 italic">
              {m.field_no_email()}
            </div>
          {/if}
        {:else if field.type === 'link'}
          {#if value}
            <div class="bg-input-bg rounded-lg px-3 py-2">
              {#if value.includes('@')}
                <a
                  href="mailto:{value}"
                  class="text-foreground hover:text-primary font-medium underline-offset-4 transition-colors hover:underline"
                  >{value}</a
                >
              {:else if value.startsWith('tel:') || value.match(/^[\+]?[1-9][\d]{0,15}$/)}
                <a
                  href="tel:{value.replace('tel:', '')}"
                  class="text-foreground hover:text-primary font-medium underline-offset-4 transition-colors hover:underline"
                  >{value}</a
                >
              {:else if value.startsWith('http') || value.startsWith('www.')}
                <a
                  href={value.startsWith('http') ? value : `https://${value}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-foreground hover:text-primary font-medium underline-offset-4 transition-colors hover:underline"
                  >{value}</a
                >
              {:else}
                <span class="font-medium">{value}</span>
              {/if}
            </div>
          {:else}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 italic">
              {m.field_no_link()}
            </div>
          {/if}
        {:else if field.type === 'relation'}
          {#if Array.isArray(value) && value.length > 0}
            <div class="bg-input-bg space-y-1 rounded-lg px-3 py-2">
              {#each value as item, i (i)}
                <div class="bg-background rounded border px-2 py-1 text-sm">{item}</div>
              {/each}
            </div>
          {:else if value}
            <div class="bg-input-bg rounded-lg px-3 py-2">
              <div class="bg-background rounded border px-2 py-1 text-sm">{value}</div>
            </div>
          {:else}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 italic">
              {m.field_no_selection()}
            </div>
          {/if}
        {:else if field.type === 'file'}
          {#if Array.isArray(value) && value.length > 0}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 font-medium">
              {m.field_files_selected_count({ count: value.length })}
            </div>
          {:else if value}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 font-medium">
              {m.field_one_file_selected()}
            </div>
          {:else}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 italic">
              {m.field_no_files()}
            </div>
          {/if}
        {:else if field.type === 'array'}
          {#if Array.isArray(value) && value.length > 0}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 font-medium">
              {m.field_items_count({ count: value.length })}
            </div>
          {:else}
            <div class="text-muted-foreground bg-input-bg rounded-lg px-3 py-2 italic">
              {m.field_no_items()}
            </div>
          {/if}
        {:else if field.type === 'textarea' || field.type === 'wysiwyg' || field.type === 'text'}
          <div
            class="bg-input-bg min-h-[80px] rounded-lg px-3 py-3 text-sm leading-relaxed whitespace-pre-wrap"
          >
            {value || '-'}
          </div>
        {:else if field.type === 'date'}
          <div class="bg-input-bg rounded-lg px-3 py-2 font-medium">
            {value ? formatDetailedDate(value, getUserLocale()) : '-'}
          </div>
        {:else}
          <div class="bg-input-bg rounded-lg px-3 py-2 font-medium">{value || '-'}</div>
        {/if}
      </div>
    {:else if field.type === 'string' || field.type === 'text' || field.type === 'textarea' || field.type === 'wysiwyg' || field.type === 'email' || field.type === 'link'}
      {#if isSlugField}
        <InputGroup.Root>
          <InputGroup.Input
            id={inputId}
            aria-describedby={describedBy}
            type="text"
            value={value || ''}
            placeholder={field.placeholder}
            required={field.required}
            oninput={(e) => updateValue((e.target as HTMLInputElement).value)}
            onblur={normalizeSlugOnBlur}
          />
          <InputGroup.Addon align="inline-end">
            <InputGroup.Button
              size="icon-xs"
              onclick={generateSlugFromTitle}
              title={m.field_slug_generate_title()}
              disabled={!titleValue || readonly}
            >
              <RefreshCw class="h-3.5 w-3.5" />
            </InputGroup.Button>
          </InputGroup.Addon>
        </InputGroup.Root>
      {:else if field.type === 'wysiwyg' && wysiwygModule}
        {#await wysiwygModule}
          <div class="flex items-center justify-center rounded-lg border p-8">
            <div class="flex items-center gap-2">
              <div
                class="border-primary h-4 w-4 animate-spin rounded-full border-2 border-t-transparent"
              ></div>
              {m.field_wysiwyg_loading()}
            </div>
          </div>
        {:then m}
          <m.default
            value={value || ''}
            mode={field.mode}
            enterKey={field.enterKey}
            placeholder={field.placeholder}
            required={field.required}
            onChange={updateValue}
          />
        {:catch}
          <div class="bg-input-bg rounded-lg border p-4 text-center">
            <p class="text-muted-foreground">{m.field_wysiwyg_load_failed()}</p>
          </div>
        {/await}
      {:else if field.type === 'textarea'}
        <TextareaField
          id={inputId}
          {describedBy}
          value={value || ''}
          placeholder={field.placeholder}
          required={field.required}
          onChange={updateValue}
        />
      {:else}
        <TextField
          id={inputId}
          {describedBy}
          value={value || ''}
          placeholder={field.placeholder}
          required={field.required}
          onChange={updateValue}
        />
      {/if}
    {:else if field.type === 'array' && field.items?.type === 'object'}
      <ArrayField
        label={field.showLabel !== false ? fieldLabel(fieldKey, field) : ''}
        items={value || []}
        itemSchema={field.items.properties || {}}
        required={field.required}
        nestable={!!field.nestable}
        onChange={updateValue}
      />
    {:else if field.type === 'date'}
      <DateField
        id={inputId}
        {describedBy}
        value={value || ''}
        placeholder={field.placeholder}
        required={field.required}
        onChange={updateValue}
      />
    {:else if field.type === 'number'}
      <!-- 0 is a value; an emptied field is none -->
      <Input
        id={inputId}
        aria-describedby={describedBy}
        type="number"
        value={value ?? ''}
        placeholder={field.placeholder}
        required={field.required}
        disabled={readonly}
        oninput={(e) =>
          updateValue(e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
      />
    {:else if field.type === 'boolean'}
      <BooleanField id={inputId} {describedBy} value={value || false} onChange={updateValue} />
    {:else if field.type === 'select'}
      <SelectField
        id={inputId}
        {describedBy}
        value={value || ''}
        options={field.options || []}
        placeholder={field.placeholder}
        required={field.required}
        onChange={updateValue}
      />
    {:else if field.type === 'color'}
      <ColorField
        id={inputId}
        {describedBy}
        value={value || ''}
        placeholder={field.placeholder}
        required={field.required}
        onChange={updateValue}
      />
    {:else if field.type === 'reverse' && (field.reverse?.editable === false || field.reverse?.fromBlock)}
      <!-- Opted out of editing, or sourced from a block: a plain list of what
           points here. The picker resolves candidates by collection or global
           only, so a block-sourced field has nothing to browse — rendering the
           editor would give a permanently empty one. -->
      <ReverseRelationField {value} {field} />
    {:else if field.type === 'reverse'}
      <!-- The same editor the owning side gets. Candidates come from the entity
           that owns the relation, and writes go to its junction. -->
      <RelationBrowserField
        value={value || []}
        field={{
          ...field,
          relation: {
            type: 'many-to-many',
            targetCollection: field.reverse?.fromCollection,
            targetGlobal: field.reverse?.fromGlobal
          }
        }}
        onChange={updateValue}
        {currentItemId}
      />
    {:else if field.type === 'relation' && field.relation?.type === 'many-to-many'}
      <RelationBrowserField value={value || []} {field} onChange={updateValue} {currentItemId} />
    {:else if field.type === 'relation'}
      <RelationField
        id={inputId}
        {describedBy}
        value={value || ''}
        {field}
        onChange={updateValue}
        {currentItemId}
      />
    {:else if field.type === 'file'}
      <FileField value={value || ''} {field} onChange={updateValue} />
    {:else if field.type === 'tags'}
      <TagsInput
        id={inputId}
        {describedBy}
        value={value || []}
        required={field.required}
        onChange={updateValue}
      />
    {:else}
      <TextField
        id={inputId}
        {describedBy}
        value={value || ''}
        placeholder={field.placeholder}
        required={field.required}
        onChange={updateValue}
      />
    {/if}
  </div>
{/if}
