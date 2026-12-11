<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { m } from '$sailor/i18n';

  /** A repeatable or relational global with no items yet, and a button to add the first. */
  let {
    global,
    canCreate = true,
    onAdd
  }: {
    global: { name: { singular: string; plural: string }; options?: { readonly?: boolean } };
    canCreate?: boolean;
    onAdd?: () => void;
  } = $props();

  const readonly = $derived(!!global.options?.readonly);
</script>

<EmptyState
  title={m.globals_table_empty_title({ plural: global.name.plural.toLowerCase() })}
  text={readonly
    ? m.globals_table_empty_readonly({ plural: global.name.plural })
    : canCreate
      ? m.globals_table_empty_text({ singular: global.name.singular.toLowerCase() })
      : m.globals_no_create_permission()}
>
  {#if onAdd && canCreate && !readonly}
    <Button onclick={onAdd}>
      <Plus />{m.globals_table_add_button({ label: global.name.singular })}
    </Button>
  {/if}
</EmptyState>
