<script lang="ts">
  import { cn } from 'sailorcms/utils/shadcn.js';

  /**
   * Where a dragged item will land: a line with a small ring at its start between two
   * items, or a dashed box over the item it will go inside. Positioned by the caller,
   * through `class` and `style`, inside a `relative` parent.
   */
  let {
    inside = false,
    label,
    vertical = false,
    class: className = '',
    style = ''
  }: {
    /** Into the item, rather than beside it. */
    inside?: boolean;
    /** Says where an `inside` drop goes, e.g. "Into Filter". */
    label?: string;
    /** A vertical line, for items laid out in a row. */
    vertical?: boolean;
    class?: string;
    style?: string;
  } = $props();
</script>

{#if inside}
  <div
    class={cn(
      'border-primary bg-primary/5 pointer-events-none absolute inset-0 z-10 rounded-lg border-2 border-dashed',
      className
    )}
    {style}
    aria-hidden="true"
  >
    {#if label}
      <span
        class="bg-primary text-primary-foreground absolute top-1/2 right-3 -translate-y-1/2 rounded-full px-2 py-0.5 text-[11px] font-semibold"
        >{label}</span
      >
    {/if}
  </div>
{:else}
  <div
    class={cn(
      'pointer-events-none absolute z-20 flex items-center',
      vertical ? 'inset-y-0 w-0.5 flex-col' : 'inset-x-0 h-0.5',
      className
    )}
    {style}
    aria-hidden="true"
  >
    <span
      class={[
        'border-primary bg-background size-2.5 shrink-0 rounded-full border-2',
        vertical ? '-mt-1' : '-ml-1'
      ]}
    ></span>
    <span class={['bg-primary flex-1 rounded-full', vertical ? 'w-0.5' : 'h-0.5']}></span>
  </div>
{/if}
