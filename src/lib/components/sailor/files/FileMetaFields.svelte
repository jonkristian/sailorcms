<script lang="ts">
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import { Textarea } from 'sailorcms/components/ui/textarea/index.js';
  import TagsInput from 'sailorcms/components/sailor/fields/TagsInput.svelte';
  import { m } from '$sailor/i18n';

  type Tag = { id: string; name: string };

  /**
   * What describes a file: alt text for images, flagged while missing, then title,
   * description and tags. Shared by the media library's details and the edit dialog.
   */
  let {
    alt = $bindable(''),
    title = $bindable(''),
    description = $bindable(''),
    tags = $bindable([]),
    image = false,
    disabled = false
  }: {
    alt?: string;
    title?: string;
    description?: string;
    tags?: Tag[];
    /** Whether it's an image, which needs alt text. */
    image?: boolean;
    disabled?: boolean;
  } = $props();

  const uid = $props.id();
  const ALT_MAX = 125;
</script>

<div class="flex flex-col gap-4">
  {#if image}
    <div class="flex flex-col gap-1.5">
      <Label for="{uid}-alt">{m.media_edit_alt_text()}</Label>
      <Textarea
        id="{uid}-alt"
        bind:value={alt}
        placeholder={m.media_edit_alt_placeholder()}
        class={['min-h-20 resize-none', !alt.trim() && 'border-destructive']}
        aria-describedby="{uid}-alt-hint"
        {disabled}
      />
      <p id="{uid}-alt-hint" class="text-muted-foreground flex gap-2 text-xs">
        {#if !alt.trim()}
          <span class="text-destructive font-medium">{m.media_alt_missing()}</span>
        {:else if alt.length > ALT_MAX}
          <span class="text-warning">{m.media_edit_alt_long_warning()}</span>
        {:else}
          <span>{m.media_alt_read_aloud()}</span>
        {/if}
        <span class="ml-auto tabular-nums">{alt.length}/{ALT_MAX}</span>
      </p>
    </div>
  {/if}

  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-title">{m.media_edit_title_label()}</Label>
    <Input
      id="{uid}-title"
      bind:value={title}
      placeholder={m.media_edit_title_placeholder()}
      {disabled}
    />
  </div>

  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-description">{m.media_edit_description_label()}</Label>
    <Textarea
      id="{uid}-description"
      bind:value={description}
      placeholder={m.media_edit_description_placeholder()}
      class="min-h-16 resize-none"
      {disabled}
    />
  </div>

  <div class="flex flex-col gap-1.5">
    <Label>{m.media_edit_tags_label()}</Label>
    <TagsInput
      value={tags}
      placeholder={m.media_edit_tags_placeholder()}
      scope="media"
      {disabled}
      onChange={(next) => (tags = next as Tag[])}
    />
  </div>
</div>
