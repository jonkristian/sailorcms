<script lang="ts" module>
  import { getContext, setContext, type Snippet } from 'svelte';

  const KEY = Symbol('sailor-side-panel');

  /** Whether this component sits in a side panel, so cards can drop their box there. */
  export const inSidePanel = () => getContext<boolean>(KEY) ?? false;
</script>

<script lang="ts">
  /**
   * The panel on the right of an editor or settings page: settings, setup and maintenance,
   * sticky under the header beside the content and below it on phones.
   */
  let {
    hidden = false,
    label,
    children
  }: {
    hidden?: boolean;
    /** Names the panel for screen readers, when it isn't plain settings. */
    label?: string;
    children: Snippet;
  } = $props();

  setContext(KEY, true);
</script>

<!-- The column runs as tall as the page; what's in it sticks at most a viewport high and
     scrolls on its own, so the panel never makes the page longer -->
<div
  role={label ? 'complementary' : undefined}
  aria-label={label}
  class={[
    'bg-background border-t lg:w-80 lg:shrink-0 lg:border-t-0 lg:border-l',
    hidden && 'hidden'
  ]}
>
  <div
    class="flex flex-col gap-6 py-6 lg:sticky lg:top-(--header-height) lg:max-h-[calc(100svh-var(--header-height))] lg:overflow-y-auto lg:px-6"
  >
    {@render children()}
  </div>
</div>
