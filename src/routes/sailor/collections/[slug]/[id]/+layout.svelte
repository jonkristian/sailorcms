<script lang="ts">
  import { page } from '$app/state';

  let { children } = $props();
</script>

<!-- Fresh per item and language, so the editor never shows the last one's content -->
{#key `${page.params.slug}/${page.params.id}:${page.data.currentLocale}`}
  {@render children()}
{/key}
