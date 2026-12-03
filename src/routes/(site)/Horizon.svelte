<script lang="ts">
  /**
   * The front page's horizon: Sailor's contour waves across the page, with the
   * sail coming in over them once. Waves stay still; in Sailor, moving water
   * means something is working.
   */
</script>

<div class="horizon" aria-hidden="true">
  <svg class="sea" viewBox="0 0 1200 90" preserveAspectRatio="none" fill="none">
    <path
      vector-effect="non-scaling-stroke"
      d="M0 34 C75 18 225 50 300 34 C375 18 525 50 600 34 C675 18 825 50 900 34 C975 18 1125 50 1200 34"
    />
    <path
      vector-effect="non-scaling-stroke"
      d="M0 56 C90 42 210 68 300 56 C390 42 510 68 600 56 C690 42 810 68 900 56 C990 42 1110 68 1200 56"
    />
    <path
      vector-effect="non-scaling-stroke"
      d="M0 76 C100 66 200 84 300 76 C400 66 500 84 600 76 C700 66 800 84 900 76 C1000 66 1100 84 1200 76"
    />
  </svg>
  <svg class="boat" viewBox="7 3 20 18">
    <path class="main" d="M15.5 4.5 C22.5 8.5 25.5 14.5 26 20.5 L15.5 20.5 Z" />
    <path class="jib" d="M13.5 8 C10.8 11.8 8.6 16.2 8 20.5 L13.5 20.5 Z" />
  </svg>
</div>

<style>
  .horizon {
    position: relative;
    height: clamp(5rem, 11vw, 8rem);
  }

  .sea {
    position: absolute;
    inset: auto 0 0;
    width: 100%;
    height: 70%;
    stroke: var(--wave);
    stroke-width: 1.5;
  }

  /* Rides the first wave, about two thirds across */
  .boat {
    position: absolute;
    left: 66%;
    bottom: 41%;
    width: clamp(2.5rem, 5vw, 3.75rem);
    animation: arrive 2.4s cubic-bezier(0.22, 0.9, 0.3, 1) both;
  }

  .main {
    fill: var(--ink);
  }

  .jib {
    fill: var(--accent);
  }

  /* In from the left, heeling over as it comes, upright as it stops */
  @keyframes arrive {
    from {
      transform: translateX(-40vw) rotate(-8deg);
      opacity: 0;
    }
    30% {
      opacity: 1;
    }
    to {
      transform: none;
    }
  }
</style>
