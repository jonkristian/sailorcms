<!--
  What `ShadowUi` mounts in its shadow root: the component, with its sheets,
  selects and popovers opening in the shadow root too, where our styles are.
-->
<script lang="ts">
  import { BitsConfig } from 'bits-ui';
  import type { Component } from 'svelte';

  let {
    component: Inner,
    props,
    portal
  }: {
    component: Component<Record<string, unknown>>;
    props: Record<string, unknown>;
    portal: HTMLElement;
  } = $props();
</script>

<BitsConfig defaultPortalTo={portal}>
  <Inner {...props} />
</BitsConfig>
