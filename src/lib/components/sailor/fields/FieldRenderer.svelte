<script lang="ts">
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { plainTitle } from 'sailorcms/core/content/display';
  import { adminFieldLabel, adminFieldText } from 'sailorcms/core/ui/field-text';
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
    mode = 'edit',
    hintBelow = false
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
    /** The description under the control, where the label sits apart from it. */
    hintBelow?: boolean;
  } = $props();

  import { Input } from 'sailorcms/components/ui/input/index.js';
  import * as InputGroup from 'sailorcms/components/ui/input-group/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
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
  import InlineTextField from './InlineTextField.svelte';
  import TextareaField from './TextareaField.svelte';
  import RelationField from './RelationField.svelte';
  import RelationBrowserField from './RelationBrowserField.svelte';
  import ReverseRelationField from './ReverseRelationField.svelte';
  import FileField from './FileField.svelte';
  import TagsInput from './TagsInput.svelte';

  // The label names the control: simple fields take `inputId` on their input,
  // composite ones (arrays, files, rich text, relation lists) are a group
  // labelled by it. A description is announced with the field.
  const uid = $props.id();
  const inputId = `${uid}-input`;
  const labelId = `${uid}-label`;
  const descriptionId = `${uid}-description`;
  const description = $derived(adminFieldText(fieldKey, field, 'description')?.trim() || null);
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

    const base = slugify(plainTitle(titleValue), {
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
  <!-- Its own hint shows only while this field is in use (a nested field's doesn't) -->
  <div
    class={['flex flex-col gap-2', !hintBelow && '[&:not(:focus-within)>[data-hint]]:hidden']}
    role={composite ? 'group' : undefined}
    aria-labelledby={composite ? labelId : undefined}
    aria-describedby={composite ? describedBy : undefined}
  >
    {#if field.showLabel !== false}
      <Label
        id={labelId}
        for={composite || showingValue ? undefined : inputId}
        class="text-muted-foreground"
      >
        {adminFieldLabel(fieldKey, field)}
        {#if field.required}
          <span class="text-primary-ink" aria-hidden="true">*</span>
        {/if}
      </Label>
    {/if}

    {#if showingValue}
      <ReadField {field} {value} {fieldKey} variant="value" />
    {:else if field.type === 'string' || field.type === 'text' || field.type === 'textarea' || field.type === 'wysiwyg' || field.type === 'email' || field.type === 'link'}
      {#if isSlugField}
        <InputGroup.Root>
          <InputGroup.Input
            id={inputId}
            aria-describedby={describedBy}
            type="text"
            value={value || ''}
            placeholder={adminFieldText(fieldKey, field, 'placeholder')}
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
          <div
            class="text-muted-foreground text-hint border-input bg-input-bg flex items-center justify-center gap-2 rounded-lg border p-8"
          >
            <WakeLoader label={m.field_wysiwyg_loading()} />
            {m.field_wysiwyg_loading()}
          </div>
        {:then m}
          <m.default
            value={value || ''}
            mode={field.mode}
            enterKey={field.enterKey}
            placeholder={adminFieldText(fieldKey, field, 'placeholder')}
            required={field.required}
            onChange={updateValue}
          />
        {:catch}
          <div class="border-input bg-input-bg rounded-lg border p-4 text-center">
            <p class="text-muted-foreground">{m.field_wysiwyg_load_failed()}</p>
          </div>
        {/await}
      {:else if (field.type === 'string' || field.type === 'text') && field.marks?.length}
        <InlineTextField
          id={inputId}
          {describedBy}
          value={value || ''}
          marks={field.marks}
          placeholder={adminFieldText(fieldKey, field, 'placeholder')}
          onChange={updateValue}
        />
      {:else if field.type === 'textarea'}
        <TextareaField
          id={inputId}
          {describedBy}
          value={value || ''}
          placeholder={adminFieldText(fieldKey, field, 'placeholder')}
          required={field.required}
          onChange={updateValue}
        />
      {:else}
        <TextField
          id={inputId}
          {describedBy}
          value={value || ''}
          placeholder={adminFieldText(fieldKey, field, 'placeholder')}
          required={field.required}
          onChange={updateValue}
        />
      {/if}
    {:else if field.type === 'array' && field.items?.type === 'object'}
      <ArrayField
        label={field.showLabel !== false ? adminFieldLabel(fieldKey, field) : ''}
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
        placeholder={adminFieldText(fieldKey, field, 'placeholder')}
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
        placeholder={adminFieldText(fieldKey, field, 'placeholder')}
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
        placeholder={adminFieldText(fieldKey, field, 'placeholder')}
        required={field.required}
        onChange={updateValue}
      />
    {:else if field.type === 'color'}
      <ColorField
        id={inputId}
        {describedBy}
        value={value || ''}
        placeholder={adminFieldText(fieldKey, field, 'placeholder')}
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
        placeholder={adminFieldText(fieldKey, field, 'placeholder')}
        required={field.required}
        onChange={updateValue}
      />
    {/if}
    {#if description}
      <p id={descriptionId} data-hint class="text-muted-foreground text-hint">{description}</p>
    {/if}
  </div>
{/if}
