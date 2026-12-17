<script lang="ts">
  import { m } from '$sailor/i18n';
  import { languageName } from 'sailorcms/core/ui/language-name';
  import LanguageMenu from './LanguageMenu.svelte';
  import StatusDot from '../StatusDot.svelte';
  import AudienceMenu from './AudienceMenu.svelte';
  import type { AudienceConfig } from 'sailorcms/core/settings/audiences';

  /**
   * About an item, by its title in the page header: its status and the language being
   * edited. The status changes by saving, from the save button's menu; the language opens
   * a list of the item's languages, marking the ones still to translate. With `audience`,
   * the side of the site the page is shown for follows. The way back is the header's own
   * `back`.
   */
  let {
    status,
    locales = [],
    current = null,
    translated = [],
    audience
  }: {
    status?: string | null;
    locales?: string[];
    current?: string | null;
    translated?: string[];
    /** The audience menu: the site's audiences, the side shown (null: everyone). */
    audience?: {
      config: AudienceConfig;
      value: string | null;
      onChange: (side: string | null) => void;
    } | null;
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
  {#if audience}
    {#if status || language}<span aria-hidden="true">/</span>{/if}
    <AudienceMenu {...audience} />
  {/if}
</span>
