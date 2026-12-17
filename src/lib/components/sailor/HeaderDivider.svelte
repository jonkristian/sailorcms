<script lang="ts">
  import { Separator } from 'sailorcms/components/ui/dropdown-menu/index.js';
  import { inHeaderMenu } from './header-buttons';

  /** Between groups of the header's icon actions: a thin rule, or a separator in the phone menu. */
  const inMenu = inHeaderMenu();
</script>

{#if inMenu}
  <Separator />
{:else}
  <span class="bg-border h-5 w-px" aria-hidden="true"></span>
{/if}
