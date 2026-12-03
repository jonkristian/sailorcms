<script lang="ts">
  import { untrack } from 'svelte';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Puzzle from '@lucide/svelte/icons/puzzle';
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
  import { isPower } from 'sailorcms/components/sailor/editor/editor-layout.svelte';
  import { toast } from 'sailorcms/core/ui/toast';
  import { useUnsavedChanges } from 'sailorcms/core/hooks/unsaved-changes.svelte';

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
    back: { label: string; href: string };
    locale: {
      localized?: boolean;
      availableLocales?: string[];
      currentLocale?: string | null;
      translatedLocales?: string[];
    };
    readonly?: boolean;
    save: (data: Record<string, any>) => Promise<{ success: boolean; error?: string }>;
  } = $props();

  const fields = $derived(
    Object.entries(global.fields as Record<string, Field>).filter(([, field]) => !field.hidden)
  );

  // Publishing: with draft and published to choose from, the header's buttons and status
  // menu handle the status, so it leaves the settings
  const statuses = $derived<string[]>(
    (global.fields?.status?.options ?? []).map((o: any) => (typeof o === 'string' ? o : o.value))
  );
  const publishing = $derived(statuses.includes('draft') && statuses.includes('published'));

  const at = (position: string) =>
    fields.filter(([key, field]) => {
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

  async function handleSave(next?: string) {
    if (submitting || !editing) return;
    submitting = true;
    try {
      const data: Record<string, any> = { ...values, ...(next ? { status: next } : {}) };
      for (const key of ['id', 'created_at', 'updated_at']) if (item?.[key]) data[key] = item[key];
      const result = await save(data);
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

<Header {title} {description} contained={false} compact={power} {submitting}>
  {#snippet eyebrow()}
    <EditorEyebrow
      {back}
      status={values.status || null}
      statuses={publishing && editing ? statuses : []}
      onStatus={(next) => setField('status', next)}
      locales={locale.localized ? locale.availableLocales : []}
      current={locale.currentLocale}
      translated={locale.translatedLocales}
    />
  {/snippet}
  {#snippet primary()}
    {#if readonly}{:else if !editing}
      <Button size="lg" class="px-4 font-semibold" onclick={() => (mode = 'edit')}>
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
        {isNew}
        {unsaved}
      />
    {/if}
  {/snippet}
</Header>

<div class="flex flex-col gap-6 px-6 md:flex-row xl:gap-10">
  <!-- The fields, in one reading column -->
  <div class="flex min-w-0 flex-1 justify-center">
    <div
      class={['flex w-full min-w-0 flex-col gap-6 pt-4 pb-10', power ? 'max-w-6xl' : 'max-w-3xl']}
    >
      <PrefillNotice from={item?._localePrefilledFrom} locale={locale.currentLocale ?? null} />
      {#if power}
        <section class="bg-card ring-border flex flex-col gap-3 rounded-lg p-4 ring-1">
          <PropertySheet
            fields={[...columnFields, ...sidebarFields]}
            {values}
            onChange={setField}
            {entityType}
            titleValue={values.title}
          />
          <div class="border-t pt-3"><ItemHistory {item} inline /></div>
        </section>
      {:else if columnFields.length}
        <div
          class={editing
            ? 'flex flex-col gap-6'
            : 'bg-card ring-border divide-border divide-y rounded-xl px-6 ring-1'}
        >
          {@render fieldList(columnFields, 'main')}
        </div>
      {:else}
        <div class="flex flex-col items-center gap-2 py-12 text-center">
          <Puzzle class="text-muted-foreground size-10" />
          <h3 class="text-lg font-semibold">{m.global_no_main_fields_title()}</h3>
          <p class="text-muted-foreground">{m.global_no_main_fields_text()}</p>
        </div>
      {/if}
      {#if !power && !sidebarFields.length}<ItemHistory {item} inline />{/if}
    </div>
  </div>

  <!-- Settings: a sticky column on desktop, below the fields on mobile -->
  {#if !power && sidebarFields.length}
    <div
      class="bg-background border-t md:sticky md:top-(--header-height) md:h-[calc(100vh-var(--header-height))] md:w-80 md:border-t-0 md:border-l"
    >
      <div class="flex flex-col gap-6 overflow-y-auto p-4 md:h-full">
        <div class="flex flex-col gap-4">{@render fieldList(sidebarFields, 'sidebar')}</div>
        <Separator />
        <ItemHistory {item} />
      </div>
    </div>
  {/if}
</div>
