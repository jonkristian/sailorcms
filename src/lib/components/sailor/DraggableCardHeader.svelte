<script lang="ts">
  /**
   * Names the count columns of a list of DraggableCards, right above them. Only the
   * right side carries text; the spacers match a row's trailing controls so each
   * label sits over its numbers.
   */
  let { labels, menu = true }: { labels: string[]; /** Rows have a ••• menu. */ menu?: boolean } =
    $props();
</script>

{#if labels.length}
  <div
    class="text-muted-foreground flex min-h-9 items-center justify-end pr-1.5 pl-4 text-xs"
    aria-hidden="true"
  >
    {#each labels as label (label)}
      <!-- Right-aligned over its numbers; a long label runs left into the empty header -->
      <span class="flex w-16 shrink-0 justify-end whitespace-nowrap">{label}</span>
    {/each}
    {#if menu}<span class="size-8 shrink-0"></span>{/if}
  </div>
{/if}
