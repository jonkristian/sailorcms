<script lang="ts">
  import { m } from '$sailor/i18n';
  /**
   * The Wake: two waves that only ever appear moving, so motion always means work in progress.
   * `tile` draws it as the full mark; without it, it's a bare icon in the current text colour.
   */
  let {
    class: className = 'size-4',
    label = m.overlay_loading(),
    tile = false
  }: { class?: string; label?: string; tile?: boolean } = $props();
  const uid = $props.id();
</script>

<svg class={className} viewBox={tile ? '0 0 32 32' : '0 0 16 16'} role="status" aria-label={label}>
  {#if tile}
    <defs><clipPath id="wake-tile-{uid}"><rect width="32" height="32" rx="8" /></clipPath></defs>
    <rect width="32" height="32" rx="8" fill="#13283d" />
    <g clip-path="url(#wake-tile-{uid})" fill="none" stroke-width="2.6" stroke-linecap="round">
      <path
        class="wave slow-1"
        stroke="#f4f8fb"
        d="M-16 12.5 C-12 9 -4 16 0 12.5 C4 9 12 16 16 12.5 C20 9 28 16 32 12.5 C36 9 44 16 48 12.5"
      />
      <path
        class="wave slow-2"
        stroke="#4ec4d3"
        d="M-16 20.5 C-12 17 -4 24 0 20.5 C4 17 12 24 16 20.5 C20 17 28 24 32 20.5 C36 17 44 24 48 20.5"
      />
    </g>
  {:else}
    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
      <path
        class="wave fast-1"
        d="M0 5.5 C2 3.5 6 7.5 8 5.5 C10 3.5 14 7.5 16 5.5 C18 3.5 22 7.5 24 5.5 C26 3.5 30 7.5 32 5.5"
      />
      <path
        class="wave fast-2"
        opacity="0.6"
        d="M0 10.5 C2 8.5 6 12.5 8 10.5 C10 8.5 14 12.5 16 10.5 C18 8.5 22 12.5 24 10.5 C26 8.5 30 12.5 32 10.5"
      />
    </g>
  {/if}
</svg>

<style>
  svg {
    overflow: hidden;
  }
  /* Each wave drifts by exactly one period, so the loop is seamless */
  .slow-1 {
    animation: drift-16 1.2s linear infinite;
  }
  .slow-2 {
    animation: drift-16 1.8s linear infinite;
  }
  .fast-1 {
    animation: drift-8 0.9s linear infinite;
  }
  .fast-2 {
    animation: drift-8 1.4s linear infinite;
  }
  @keyframes drift-16 {
    to {
      transform: translateX(-16px);
    }
  }
  @keyframes drift-8 {
    to {
      transform: translateX(-8px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .wave {
      animation: none;
    }
  }
</style>
