<script lang="ts">
  /** Shown when a new translation was prefilled from another language; saving creates the translation. */
  let { from, locale }: { from?: string | null; locale: string | null } = $props();
</script>

{#if from}
  <div class="bg-card/60 text-muted-foreground mb-2 rounded-md border border-dashed px-3 py-2 text-xs">
    New translation, fields prefilled from <span class="font-medium">{from}</span>. Edit as needed; saving
    creates the {locale} version.
  </div>
{/if}
