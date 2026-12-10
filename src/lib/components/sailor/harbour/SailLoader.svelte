<!-- Its styles go with it into whichever root it renders in, the widget's shadow root too -->
<svelte:options css="injected" />

<script lang="ts">
  import { m } from '$sailor/i18n';
  /**
   * The logo, at anchor while the water rolls past: the boat stays exactly as drawn,
   * so its edges stay crisp, and only the waterline moves, one wave as in the logo.
   * For waiting on a whole page; small busy states use WakeLoader. The mainsail takes
   * the text colour, the jib and the water the brand teal. With `label` null it is
   * decoration, and `rolling` stops and starts the water.
   */
  let {
    class: className = 'size-14',
    label = m.overlay_loading(),
    rolling = true
  }: { class?: string; label?: string | null; rolling?: boolean } = $props();
  const uid = $props.id();
</script>

<!-- The wrapper is a size container, so the drawing can simplify itself when it's small -->
<span
  class={['sail-loader block', !rolling && 'still', className]}
  role={label === null ? undefined : 'status'}
  aria-label={label ?? undefined}
  aria-hidden={label === null || undefined}
>
  <svg class="size-full" viewBox="2 3 28 27" aria-hidden="true">
    <defs>
      <!-- The water fades out at both sides instead of stopping in a hard edge -->
      <linearGradient id="sail-fade-{uid}" x1="2" x2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity="0" />
        <stop offset="0.2" stop-color="#fff" />
        <stop offset="0.8" stop-color="#fff" />
        <stop offset="1" stop-color="#fff" stop-opacity="0" />
      </linearGradient>
      <mask id="sail-water-{uid}" maskUnits="userSpaceOnUse" x="2" y="3" width="28" height="27">
        <rect x="2" y="3" width="28" height="27" fill="url(#sail-fade-{uid})" />
      </mask>
    </defs>
    <path fill="currentColor" d="M15.5 4.5 C22.5 8.5 25.5 14.5 26 20.5 L15.5 20.5 Z" />
    <path class="jib" d="M13.5 8 C10.8 11.8 8.6 16.2 8 20.5 L13.5 20.5 Z" />
    <!-- The wave drifts by exactly one period, so the loop never shows a seam -->
    <g mask="url(#sail-water-{uid})" fill="none" stroke-linecap="round">
      <path
        class="water waterline"
        d="M-6.5 25.5 C-3.5 23 0.5 28 3.5 25.5 C6.5 23 10.5 28 13.5 25.5 C16.5 23 20.5 28 23.5 25.5 C26.5 23 30.5 28 33.5 25.5 C36.5 23 40.5 28 43.5 25.5"
      />
    </g>
  </svg>
</span>

<style>
  .sail-loader {
    container-type: inline-size;
  }
  .jib {
    fill: var(--color-primary);
    opacity: 0.8;
  }
  .water {
    stroke: var(--color-primary);
  }
  .waterline {
    stroke-width: 1.6;
    animation: roll 2.4s linear infinite;
  }
  .still .water {
    animation-play-state: paused;
  }
  @keyframes roll {
    to {
      transform: translateX(-10px);
    }
  }
  /* Small, a thin wave gets lost: a little bolder */
  @container (max-width: 28px) {
    .waterline {
      stroke-width: 2.2;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .water {
      animation: none;
    }
  }
</style>
