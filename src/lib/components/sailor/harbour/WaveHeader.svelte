<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * Page header with the contour waves along its bottom edge.
   * The waves rest while `saveState` is idle, drift in the accent colour while saving,
   * and turn green briefly when saved.
   */
  let {
    saveState = 'idle',
    tall = false,
    compact = false,
    class: className = '',
    inner = 'px-6 md:px-10',
    children
  }: {
    saveState?: 'idle' | 'saving' | 'saved';
    tall?: boolean;
    /** Less padding, and the waves only show while saving, for dense screens. */
    compact?: boolean;
    class?: string;
    /** Width and padding of the content, to line up with the page below. */
    inner?: string;
    children: Snippet;
  } = $props();
</script>

<header
  class={['bg-card relative overflow-hidden border-b', className]}
  data-save={saveState}
  data-compact={compact || undefined}
>
  <div
    class={[
      'waves pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden',
      tall ? 'h-10' : compact ? 'h-4' : 'h-6'
    ]}
    aria-hidden="true"
  >
    <svg
      class="h-full"
      viewBox="0 0 1200 60"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
    >
      <path
        vector-effect="non-scaling-stroke"
        stroke-width="1.25"
        d="M0 22 C75 6 225 38 300 22 C375 6 525 38 600 22 C675 6 825 38 900 22 C975 6 1125 38 1200 22"
      />
      <path
        vector-effect="non-scaling-stroke"
        stroke-width="1.25"
        d="M0 40 C90 26 210 52 300 40 C390 26 510 52 600 40 C690 26 810 52 900 40 C990 26 1110 52 1200 40"
      />
    </svg>
  </div>
  <div class={['relative', inner, tall ? 'pt-8 pb-12' : compact ? 'pt-3 pb-5' : 'pt-5 pb-8']}>
    {@render children()}
  </div>
</header>

<style>
  .waves {
    color: var(--wave);
    transition:
      color 0.6s,
      opacity 0.3s;
  }
  [data-compact]:not([data-save='saving'], [data-save='saved']) .waves {
    opacity: 0;
  }
  .waves svg {
    width: 200%;
  }
  [data-save='saving'] .waves {
    color: var(--primary);
  }
  [data-save='saving'] .waves svg {
    animation: drift 1.1s linear infinite;
  }
  [data-save='saved'] .waves {
    color: var(--success);
  }
  @keyframes drift {
    to {
      transform: translateX(-50%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    [data-save='saving'] .waves svg {
      animation: none;
    }
  }
</style>
