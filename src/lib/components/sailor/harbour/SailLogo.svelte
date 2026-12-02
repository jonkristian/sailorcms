<script lang="ts">
  /**
   * Sailor's main logo: a sail with the wave as its waterline.
   * The bare mark takes the surrounding text colour, for surfaces that already have a background;
   * `color` paints the small sail in the brand teal, as on the app icon. `tile` is the standalone
   * app icon.
   */
  import emblemSvg from 'sailorcms/assets/emblem.svg?raw';
  import emblemTileSvg from 'sailorcms/assets/emblem-tile.svg?raw';

  let {
    class: className = 'size-10',
    title = 'Sailor',
    tile = false,
    color = false
  }: { class?: string; title?: string; tile?: boolean; color?: boolean } = $props();
</script>

<span class={['block [&>svg]:size-full', color && 'color', className]} role="img" aria-label={title}
  >{@html tile ? emblemTileSvg : emblemSvg}</span
>

<style>
  .color :global(.jib) {
    fill: var(--sidebar-ring);
    opacity: 1;
  }
</style>
