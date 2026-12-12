<script lang="ts">
  import { m } from '$sailor/i18n';
  import { languageName } from 'sailorcms/core/ui/language-name';

  /** Shown when a new translation was prefilled from another language; saving creates the translation. */
  let { from, locale }: { from?: string | null; locale: string | null } = $props();
</script>

{#if from}
  <div class="bg-card/60 text-muted-foreground rounded-md border border-dashed text-hint px-3 py-2">
    {m.prefill_notice({ from: languageName(from), locale: locale ? languageName(locale) : '' })}
  </div>
{/if}
