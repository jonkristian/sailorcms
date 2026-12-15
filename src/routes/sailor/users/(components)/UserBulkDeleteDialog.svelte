<script lang="ts">
  import ConfirmDialog from 'sailorcms/components/sailor/dialogs/ConfirmDialog.svelte';
  import TransferContentField, { TRASH } from './TransferContentField.svelte';
  import { m } from '$sailor/i18n';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import { toast } from 'sailorcms/core/ui/toast';
  import type { User } from '$sailor/generated/types';
  import { bulkDeleteUsers } from '../data.remote.js';

  let {
    open = $bindable(),
    userIds = [],
    availableUsers = [],
    onSuccess = () => {},
    onCancel = () => {},
    isLoading = $bindable(false)
  }: {
    open?: boolean;
    userIds?: string[];
    availableUsers?: Pick<User, 'id' | 'name' | 'email'>[];
    onSuccess?: () => void;
    onCancel?: () => void;
    isLoading?: boolean;
  } = $props();

  let adoptingUserId = $state('');
  const users = $derived(
    pluralize(userIds.length, m.common_user_singular(), m.common_user_plural())
  );
  // Nobody being deleted can take over the content
  const candidates = $derived(availableUsers.filter((user) => !userIds.includes(user.id)));

  async function handleConfirm() {
    isLoading = true;
    try {
      const result = await bulkDeleteUsers({
        ids: userIds,
        adoptingUserId: adoptingUserId && adoptingUserId !== TRASH ? adoptingUserId : undefined,
        trashContent: adoptingUserId === TRASH
      });
      if (result.success) {
        toast.success(m.toast_items_deleted_count({ count: userIds.length, items: users }));
        adoptingUserId = '';
        open = false;
        onSuccess();
      } else {
        toast.error(result.error || m.toast_delete_users_failed());
      }
    } catch {
      toast.error(m.toast_delete_users_failed());
    } finally {
      isLoading = false;
    }
  }
</script>

<ConfirmDialog
  bind:open
  title={m.users_bulk_delete_dialog_title({ count: userIds.length, users })}
  description={m.users_bulk_delete_dialog_description({ users })}
  confirmLabel={m.users_bulk_delete_button({ count: userIds.length, users })}
  destructive
  {isLoading}
  onConfirm={handleConfirm}
  onCancel={() => {
    adoptingUserId = '';
    onCancel();
  }}
>
  <TransferContentField bind:value={adoptingUserId} {candidates} />
</ConfirmDialog>
