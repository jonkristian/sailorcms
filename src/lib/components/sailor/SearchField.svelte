<script lang="ts">
  import Search from '@lucide/svelte/icons/search';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import * as InputGroup from 'sailorcms/components/ui/input-group/index.js';

  /** A search box: the magnifier, the input's look, and the browser's own clear button. */
  let {
    value = $bindable(''),
    placeholder,
    oninput,
    class: className = '',
    ...rest
  }: Omit<HTMLInputAttributes, 'value' | 'class' | 'oninput' | 'type' | 'files'> & {
    value?: string;
    /** Also the field's label. */
    placeholder: string;
    oninput?: () => void;
    class?: string;
  } = $props();
</script>

<InputGroup.Root class={className}>
  <InputGroup.Addon><Search /></InputGroup.Addon>
  <InputGroup.Input
    type="search"
    bind:value
    {oninput}
    {placeholder}
    aria-label={placeholder}
    {...rest}
  />
</InputGroup.Root>
