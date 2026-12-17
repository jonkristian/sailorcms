<script lang="ts">
  import Card from 'sailorcms/components/sailor/Card.svelte';
  import { headerMainDark } from 'sailorcms/components/sailor/header-buttons';
  import EditorLayout from 'sailorcms/components/sailor/editor/EditorLayout.svelte';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import { untrack } from 'svelte';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Puzzle from '@lucide/svelte/icons/puzzle';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import { refreshAll } from '$app/navigation';
  import { m } from '$sailor/i18n';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Separator } from 'sailorcms/components/ui/separator/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import SaveActions from 'sailorcms/components/sailor/SaveActions.svelte';
  import PrefillNotice from 'sailorcms/components/sailor/PrefillNotice.svelte';
  import FieldRenderer from 'sailorcms/components/sailor/fields/FieldRenderer.svelte';
  import EditorEyebrow from 'sailorcms/components/sailor/editor/EditorEyebrow.svelte';
  import PropertySheet from 'sailorcms/components/sailor/editor/PropertySheet.svelte';
  import ItemHistory from 'sailorcms/components/sailor/editor/ItemHistory.svelte';
  import BlockCard from 'sailorcms/components/sailor/editor/BlockCard.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import SEOFields, { refreshSeoFromContent } from 'sailorcms/components/sailor/SEOFields.svelte';
  import { SEO_FIELDS } from 'sailorcms/core/types';
  import { isPower } from 'sailorcms/components/sailor/editor/editor-layout.svelte';
  import { toast } from 'sailorcms/core/ui/toast';
  import { useUnsavedChanges } from 'sailorcms/core/hooks/unsaved-changes.svelte';
  import SaveConflictDialog from 'sailorcms/components/sailor/dialogs/SaveConflictDialog.svelte';
  import type { SaveConflict } from 'sailorcms/core/content/save';

  type Field = Record<string, any>;

  /**
   * The editor for a global: a flat one in full, or one item of a repeatable or relational
   * one. Laid out like the collection editor, with the fields in a reading column and the
   * settings beside it, or one property sheet in power editing.
   */
  let {
    global,
    item,
    isNew = false,
    title,
    description = '',
    back,
    locale,
    readonly = false,
    save
  }: {
    global: any;
    /** The saved values, if any. */
    item?: Record<string, any> | null;
    isNew?: boolean;
    title: string;
    description?: string;
    back?: { label: string; href: string };
    locale: {
      localized?: boolean;
      availableLocales?: string[];
      currentLocale?: string | null;
      translatedLocales?: string[];
    };
    readonly?: boolean;
    /** `expected` is the version the editor shows, or null to save over whatever is stored. */
    save: (
      data: Record<string, any>,
      expected: unknown
    ) => Promise<{ success: boolean; error?: string; conflict?: SaveConflict }>;
  } = $props();

  const fields = $derived(
    Object.entries(global.fields as Record<string, Field>).filter(([, field]) => !field.hidden)
  );

  // With `seo`, the SEO fields get their own card, as in the collection editor
  const seo = $derived(global.options?.seo === true);
  const laidOut = $derived(seo ? fields.filter(([key]) => !(key in SEO_FIELDS)) : fields);
  let showSeo = $state(false);

  // Publishing: with draft and published to choose from, the header's buttons and status
  // menu handle the status, so it leaves the settings
  const statuses = $derived<string[]>(
    (global.fields?.status?.options ?? []).map((o: any) => (typeof o === 'string' ? o : o.value))
  );
  const publishing = $derived(statuses.includes('draft') && statuses.includes('published'));

  const at = (position: string) =>
    laidOut.filter(([key, field]) => {
      if (publishing && key === 'status') return false;
      const where = field.position ?? (field.type === 'array' ? 'main' : 'sidebar');
      return where === position;
    });
  // Without fields for the column, as with most flat globals, the settings fill it instead
  const placed = $derived([...at('header'), ...at('main'), ...at('footer')]);
  const columnFields = $derived(placed.length ? placed : at('sidebar'));
  const sidebarFields = $derived(placed.length ? at('sidebar') : []);

  let changes = $state<Record<string, any>>({});
  const values = $derived.by(() => {
    const out: Record<string, any> = {};
    for (const [key, field] of fields) {
      out[key] =
        key in changes ? changes[key] : (item?.[key] ?? (field.type === 'array' ? [] : ''));
    }
    return out;
  });
  const unsaved = $derived(Object.keys(changes).length);
  useUnsavedChanges(() => unsaved > 0);

  function setField(key: string, value: any) {
    changes[key] = value;
  }

  // Globals can open read-only first, with an Edit button
  const readFirst = $derived(global.options?.defaultView === 'read' && !isNew);
  let mode = $state<'edit' | 'read'>(untrack(() => (readFirst ? 'read' : 'edit')));
  const editing = $derived(mode === 'edit' && !readonly);
  const power = $derived(isPower() && editing);
  const entityType = $derived(`global_${global.slug}`);

  let submitting = $state(false);
  let conflict = $state<SaveConflict | null>(null);
  let conflictOpen = $state(false);
  let conflictNext: string | undefined;

  // `overwrite` saves over someone else's save
  async function handleSave(next?: string, overwrite = false) {
    if (submitting || !editing) return;
    submitting = true;
    try {
      const data: Record<string, any> = { ...values, ...(next ? { status: next } : {}) };
      for (const key of ['id', 'created_at', 'updated_at']) if (item?.[key]) data[key] = item[key];
      const result = await save(data, overwrite || isNew ? null : (item?.updated_at ?? null));
      if (result?.conflict) {
        conflict = result.conflict;
        conflictNext = next;
        conflictOpen = true;
        return;
      }
      if (!result?.success) {
        toast.error(result?.error || m.toast_save_global_failed(), { id: 'global-save' });
        return;
      }
      toast.success(
        next === 'published'
          ? m.save_toast_published()
          : next === 'draft'
            ? m.save_toast_unpublished()
            : m.toast_global_saved(),
        { id: 'global-save' }
      );
      await refreshAll();
      changes = {};
    } catch {
      toast.error(m.toast_save_global_failed(), { id: 'global-save' });
    } finally {
      submitting = false;
    }
  }

  async function overwriteConflict() {
    await handleSave(conflictNext, true);
    conflictOpen = false;
  }

  async function discardForConflict() {
    await refreshAll();
    changes = {};
    conflictOpen = false;
  }

  function cancel() {
    changes = {};
    mode = 'read';
  }
</script>

{#snippet fieldList(list: [string, Field][], variant: 'main' | 'sidebar')}
  {#each list as [key, field] (key)}
    <FieldRenderer
      {field}
      value={values[key]}
      fieldKey={key}
      titleValue={key === 'slug' ? values.title : null}
      currentItemId={item?.id ?? null}
      {entityType}
      {variant}
      {readonly}
      mode={editing ? 'edit' : 'read'}
      onChange={(value) => setField(key, value)}
    />
  {/each}
{/snippet}

{#snippet about()}
  <EditorEyebrow
    status={values.status || null}
    locales={locale.localized ? locale.availableLocales : []}
    current={locale.currentLocale}
    translated={locale.translatedLocales}
  />
{/snippet}

<Header
  {back}
  {title}
  {description}
  contained={false}
  {submitting}
  eyebrow={values.status || (locale.localized && (locale.availableLocales?.length ?? 0) > 1)
    ? about
    : undefined}
>
  {#snippet primary()}
    {#if readonly}{:else if !editing}
      <Button
        size="lg"
        class={['px-4 font-semibold', headerMainDark]}
        onclick={() => (mode = 'edit')}
      >
        <Pencil />{m.global_edit_button({ label: global.name.singular })}
      </Button>
    {:else}
      {#if readFirst}
        <Button variant="ghost" size="lg" onclick={cancel}>{m.global_cancel()}</Button>
      {/if}
      <SaveActions
        onSave={handleSave}
        {submitting}
        hints={power}
        status={publishing ? values.status : null}
        {statuses}
        {isNew}
        {unsaved}
        onDiscard={() => (changes = {})}
      />
    {/if}
  {/snippet}
</Header>

{#snippet settingsPanel()}
  <div class="flex flex-col gap-4">{@render fieldList(sidebarFields, 'sidebar')}</div>
  <Separator />
  <ItemHistory {item} />
{/snippet}

<EditorLayout settings={!power && sidebarFields.length ? settingsPanel : undefined}>
  <PrefillNotice from={item?._localePrefilledFrom} locale={locale.currentLocale ?? null} />
  {#if power}
    <Card element="section" class="flex flex-col gap-3 p-4">
      <PropertySheet
        fields={[...columnFields, ...sidebarFields]}
        {values}
        onChange={setField}
        {entityType}
        titleValue={values.title}
      />
      {#if seo}
        <SEOFields formData={values} {entityType} titleValue={values.title} onChange={setField} />
      {/if}
      <div class="border-t pt-3"><ItemHistory {item} inline /></div>
    </Card>
  {:else if columnFields.length}
    {#if editing}
      <div class="flex flex-col gap-6">{@render fieldList(columnFields, 'main')}</div>
    {:else}
      <Card divided class="px-4">{@render fieldList(columnFields, 'main')}</Card>
    {/if}
  {:else}
    <EmptyState
      icon={Puzzle}
      title={m.global_no_main_fields_title()}
      text={m.global_no_main_fields_text()}
    />
  {/if}
  {#if seo && !power && editing}
    <BlockCard
      id="seo"
      title={m.seo_heading()}
      summary={values.meta_title || values.title}
      open={showSeo}
      onToggle={() => (showSeo = !showSeo)}
    >
      {#snippet actions()}
        <IconAction
          icon={RefreshCw}
          label={m.seo_refresh()}
          onclick={() => refreshSeoFromContent(values, values.title, setField)}
        />
      {/snippet}
      <SEOFields
        formData={values}
        {entityType}
        titleValue={values.title}
        onChange={setField}
        refresh={false}
      />
    </BlockCard>
  {/if}
  {#if !power && !sidebarFields.length}<ItemHistory {item} inline />{/if}
</EditorLayout>

<SaveConflictDialog
  bind:open={conflictOpen}
  {conflict}
  isLoading={submitting}
  onOverwrite={overwriteConflict}
  onDiscard={discardForConflict}
/>
