<script lang="ts">
  import { m } from '$sailor/i18n';
  import { languageName } from 'sailorcms/core/ui/language-name';
  import LanguageMenu from './LanguageMenu.svelte';
  import StatusDot from '../StatusDot.svelte';

  /**
   * About an item, by its title in the page header: its status and the language being
   * edited. The status changes by saving, from the save button's menu; the language opens
   * a list of the item's languages, marking the ones still to translate. The way back is
   * the header's own `back`.
   */
  let {
    status,
    locales = [],
    current = null,
    translated = []
  }: {
    status?: string | null;
    locales?: string[];
    current?: string | null;
    translated?: string[];
  } = $props();

  const missing = $derived(
    locales.filter((code) => code !== current && !translated.includes(code))
  );
  const language = $derived(!!current && locales.length > 1);
</script>

<span class="text-muted-foreground text-hint flex flex-wrap items-center gap-x-2 gap-y-1">
  {#if status}<StatusDot {status} />{/if}
  {#if status && language}<span aria-hidden="true">/</span>{/if}
  {#if language && current}
    <LanguageMenu {locales} {current} {translated} />
    {#if missing.length === 1}
      <span class="text-warning">
        {m.editor_language_missing_one({ name: languageName(missing[0]) })}
      </span>
    {:else if missing.length > 1}
      <span class="text-warning">{m.editor_language_missing_many({ count: missing.length })}</span>
    {/if}
  {/if}
</span>
