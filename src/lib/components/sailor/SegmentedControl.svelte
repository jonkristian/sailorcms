<script lang="ts" module>
  import type { Component } from 'svelte';

  export type Segment<T extends string | boolean = string> = {
    value: T;
    label: string;
    /** With an icon, the segment shows only it; the label names it. */
    icon?: Component<{ class?: string }>;
    /** A link segment, for choices kept in the URL. */
    href?: string;
  };
</script>

<script lang="ts" generics="T extends string | boolean">
  /**
   * A few mutually exclusive choices side by side, the current one raised.
   * Text segments share the width; icon segments are square. With `href`s it's
   * navigation and marks the current page; otherwise a radio group, where the
   * arrow keys move the choice.
   */
  let {
    options,
    value,
    onChange,
    label,
    size = 'md'
  }: {
    options: Segment<T>[];
    value: T;
    onChange?: (value: T) => void;
    /** Names the control for assistive tech. */
    label: string;
    size?: 'sm' | 'md';
  } = $props();

  const links = $derived(options.every((option) => option.href));

  const groupClass = $derived([
    'bg-muted flex rounded-lg p-0.5 font-semibold',
    size === 'sm' ? 'text-xs' : 'text-sm'
  ]);

  const segment = (on: boolean, icon: boolean) => [
    'focus-visible:ring-ring/50 flex items-center justify-center rounded-md whitespace-nowrap transition-colors outline-none focus-visible:ring-3',
    icon ? 'size-8' : ['flex-1', size === 'sm' ? 'px-2 py-0.5' : 'h-8 px-3'],
    on ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
  ];

  function step(e: KeyboardEvent) {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const at = options.findIndex((option) => option.value === value);
    const next = options[(at + dir + options.length) % options.length];
    onChange?.(next.value);
    const group = e.currentTarget as HTMLElement;
    queueMicrotask(() => group.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
  }
</script>

{#snippet content(option: (typeof options)[number])}
  {#if option.icon}<option.icon class="size-4" />{:else}{option.label}{/if}
{/snippet}

{#if links}
  <nav class={groupClass} aria-label={label}>
    {#each options as option (option.value)}
      <a
        href={option.href}
        aria-current={option.value === value ? 'page' : undefined}
        aria-label={option.icon ? option.label : undefined}
        title={option.icon ? option.label : undefined}
        class={segment(option.value === value, !!option.icon)}
      >
        {@render content(option)}
      </a>
    {/each}
  </nav>
{:else}
  <div role="radiogroup" aria-label={label} tabindex="-1" class={groupClass} onkeydown={step}>
    {#each options as option (option.value)}
      {const on = $derived(option.value === value)}
      <button
        type="button"
        role="radio"
        aria-checked={on}
        tabindex={on ? 0 : -1}
        aria-label={option.icon ? option.label : undefined}
        title={option.icon ? option.label : undefined}
        class={segment(on, !!option.icon)}
        onclick={() => onChange?.(option.value)}
      >
        {@render content(option)}
      </button>
    {/each}
  </div>
{/if}
