<script lang="ts">
  import { m } from '$sailor/i18n';
  /**
   * The logo, sailing: the sail rocks gently while its waterline rolls past, with a
   * fainter swell behind. For waiting on a whole page; small busy states use WakeLoader.
   * The mainsail takes the text colour, the jib and the water the brand teal.
   */
  let {
    class: className = 'size-14',
    label = m.overlay_loading()
  }: { class?: string; label?: string } = $props();
  const uid = $props.id();
</script>

<!-- The wrapper is a size container, so the drawing can simplify itself when it's small -->
<span class={['sail-loader block', className]} role="status" aria-label={label}>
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
    <g class="boat">
      <path fill="currentColor" d="M15.5 4.5 C22.5 8.5 25.5 14.5 26 20.5 L15.5 20.5 Z" />
      <path class="jib" d="M13.5 8 C10.8 11.8 8.6 16.2 8 20.5 L13.5 20.5 Z" />
    </g>
    <!-- Each wave drifts by exactly one period, so the loop never shows a seam -->
    <g mask="url(#sail-water-{uid})" fill="none" stroke-linecap="round">
      <path
        class="water swell"
        stroke-width="1.6"
        d="M-1.5 27.8 C1.5 26.4 5.5 29.2 8.5 27.8 C11.5 26.4 15.5 29.2 18.5 27.8 C21.5 26.4 25.5 29.2 28.5 27.8 C31.5 26.4 35.5 29.2 38.5 27.8 C41.5 26.4 45.5 29.2 48.5 27.8"
      />
      <path
        class="water waterline"
        stroke-width="2.4"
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
  .swell {
    opacity: 0.35;
    animation: roll 2.2s linear infinite;
  }
  .waterline {
    animation: roll 1.3s linear infinite;
  }
  /* Rocks about the waterline, as a boat does */
  .boat {
    transform-box: view-box;
    transform-origin: 16px 21px;
    animation: rock 2.6s ease-in-out infinite;
  }
  @keyframes roll {
    to {
      transform: translateX(-10px);
    }
  }
  @keyframes rock {
    0%,
    100% {
      transform: rotate(-3deg) translateY(0);
    }
    50% {
      transform: rotate(3deg) translateY(-0.6px);
    }
  }
  /* Small, the swell and the waterline blur into one band: keep one bolder wave */
  @container (max-width: 28px) {
    .swell {
      display: none;
    }
    .waterline {
      stroke-width: 2.8;
    }
  }
  /* Tiniest, as beside text: a thinner wave, so it doesn't outweigh the sail */
  @container (max-width: 14px) {
    .waterline {
      stroke-width: 2;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .boat,
    .water {
      animation: none;
    }
  }
</style>
