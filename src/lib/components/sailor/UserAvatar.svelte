<script lang="ts">
  import * as Avatar from 'sailorcms/components/ui/avatar/index.js';

  /** A person's picture, or their initials. `highlight` marks the signed-in user. */
  let {
    name,
    image,
    highlight = false,
    class: className = 'size-8'
  }: { name: string | null | undefined; image?: string | null; highlight?: boolean; class?: string } = $props();

  const initials = $derived(
    (name || '?')
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()
  );
</script>

<Avatar.Root class={className}>
  {#if image}<Avatar.Image src={image} alt="" />{/if}
  <Avatar.Fallback class={['text-xs font-bold', highlight && 'bg-primary text-primary-foreground']}>
    {initials}
  </Avatar.Fallback>
</Avatar.Root>
