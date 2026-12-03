<script lang="ts">
  import ConfirmDialog from './ConfirmDialog.svelte';
  import { m } from '$sailor/i18n';
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(),
    itemCount = 1,
    labels = { singular: m.common_item_singular(), plural: m.common_item_plural() },
    itemName = '',
    onConfirm,
    onCancel = () => {},
    isLoading = false,
    // When false (default): items are soft-deleted and can be restored from
    // /sailor/recovery. When true: this is the recovery purge — irreversible.
    permanent = false,
    description,
    body,
    children
  }: {
    open?: boolean;
    itemCount?: number;
    labels?: { singular: string; plural: string };
    itemName?: string;
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
    isLoading?: boolean;
    permanent?: boolean;
    /** Replaces the line under the title, for things that don't go to Recovery. */
    description?: string;
    /** Replaces the question in the body. */
    body?: string;
    /** Extra content under the question, e.g. a field the deletion needs. */
    children?: Snippet;
  } = $props();

  const titleText = $derived.by(() => {
    if (itemCount === 1) {
      return permanent
        ? m.delete_dialog_title_one_permanent({ item: labels.singular })
        : m.delete_dialog_title_one({ item: labels.singular });
    }
    return permanent
      ? m.delete_dialog_title_many_permanent({ count: itemCount, items: labels.plural })
      : m.delete_dialog_title_many({ count: itemCount, items: labels.plural });
  });

  const bodyText = $derived.by(() => {
    if (body) return body;
    if (itemCount === 1) {
      if (itemName) {
        return permanent
          ? m.delete_dialog_body_one_named_permanent({ name: itemName })
          : m.delete_dialog_body_one_named_soft({ name: itemName });
      }
      return permanent
        ? m.delete_dialog_body_one_permanent({ item: labels.singular })
        : m.delete_dialog_body_one_soft({ item: labels.singular });
    }
    return permanent
      ? m.delete_dialog_body_many_permanent({ count: itemCount, items: labels.plural })
      : m.delete_dialog_body_many_soft({ count: itemCount, items: labels.plural });
  });
</script>

<ConfirmDialog
  bind:open
  title={titleText}
  description={description ??
    (permanent ? m.delete_dialog_description_permanent() : m.delete_dialog_description_soft())}
  body={bodyText}
  confirmLabel={titleText}
  destructive
  {isLoading}
  {onConfirm}
  {onCancel}
  {children}
/>
