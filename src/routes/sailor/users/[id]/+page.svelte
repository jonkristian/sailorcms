<script lang="ts">
  import { untrack } from 'svelte';
  import { goto, refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import Copy from '@lucide/svelte/icons/copy';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import UserPlus from '@lucide/svelte/icons/user-plus';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import ConfirmDialog from 'sailorcms/components/sailor/dialogs/ConfirmDialog.svelte';
  import TransferContentField from '../(components)/TransferContentField.svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import UserAvatar from 'sailorcms/components/sailor/UserAvatar.svelte';
  import EditorEyebrow from 'sailorcms/components/sailor/editor/EditorEyebrow.svelte';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import SettingsCard from 'sailorcms/components/sailor/settings/SettingsCard.svelte';
  import SettingRow from 'sailorcms/components/sailor/settings/SettingRow.svelte';
  import SaveBar from 'sailorcms/components/sailor/settings/SaveBar.svelte';
  import { postAction } from 'sailorcms/components/sailor/settings/post-action';
  import { toast } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { formatDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { getRoleColor, copyUserId, shortenUserId } from 'sailorcms/core/utils/user';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  const roleOptions = $derived([
    {
      value: 'user',
      label: m.users_role_user_label(),
      description: m.users_role_user_description()
    },
    {
      value: 'editor',
      label: m.users_role_editor_label(),
      description: m.users_role_editor_description()
    },
    {
      value: 'admin',
      label: m.users_role_admin_label(),
      description: m.users_role_admin_description()
    }
  ]);

  type Values = { name: string; email: string; role: string };
  const fromUser = (): Values => ({
    name: data.targetUser?.name ?? '',
    email: data.targetUser?.email ?? '',
    role: data.targetUser?.role ?? 'user'
  });
  let saved = $state<Values>(untrack(fromUser));
  let values = $state<Values>(untrack(fromUser));
  let password = $state('');
  let confirmPassword = $state('');

  const mismatch = $derived(confirmPassword !== '' && password !== confirmPassword);
  // A new user is created with its own button, so only an existing one has unsaved edits
  const dirty = $derived(
    !data.isCreateMode &&
      (values.name !== saved.name ||
        values.email !== saved.email ||
        values.role !== saved.role ||
        password !== '' ||
        confirmPassword !== '')
  );
  const isMe = $derived(!!data.targetUser && data.targetUser.id === page.data.user?.id);
  const selectedRole = $derived(roleOptions.find((option) => option.value === values.role));

  let saving = $state(false);
  let roleChangeWarningOpen = $state(false);
  let deleteDialogOpen = $state(false);
  let deleteLoading = $state(false);
  let adoptingUserId = $state('');

  function discard() {
    values = { ...saved };
    password = '';
    confirmPassword = '';
  }

  async function save(demotionConfirmed = false) {
    if ((data.isCreateMode || password) && password !== confirmPassword) {
      toast.error(m.toast_passwords_no_match());
      return;
    }
    // Removing your own admin role locks you out of this page, so ask first
    if (!demotionConfirmed && isMe && saved.role === 'admin' && values.role !== 'admin') {
      roleChangeWarningOpen = true;
      return;
    }

    const creating = data.isCreateMode;
    saving = true;
    try {
      const result = await postAction(creating ? 'create' : 'update', {
        ...values,
        password,
        confirmPassword
      });
      if (!result.ok) {
        toast.error(result.error || m.toast_generic_error());
        return;
      }
      saved = { ...values };
      password = '';
      confirmPassword = '';
      toast.success(creating ? m.toast_user_created() : m.toast_user_updated());
      await refreshAll();
    } catch {
      toast.error(m.toast_generic_error());
    } finally {
      saving = false;
    }
  }

  async function deleteUser() {
    deleteLoading = true;
    try {
      const result = await postAction('delete', { adoptingUserId });
      if (!result.ok) {
        toast.error(result.error || m.toast_delete_user_failed());
        return;
      }
      toast.success(m.toast_user_deleted());
      deleteDialogOpen = false;
      await goto('/sailor/users');
    } catch {
      toast.error(m.toast_delete_user_failed());
    } finally {
      deleteLoading = false;
    }
  }

  function confirmRoleChange() {
    roleChangeWarningOpen = false;
    save(true);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (saving || (!data.isCreateMode && !dirty)) return;
    save();
  }

  function since(date: Date | string | null | undefined) {
    return date ? formatDate(date, getUserLocale()) : m.users_summary_na();
  }
</script>

<svelte:head>
  <title>{data.isCreateMode ? m.users_create_title() : m.users_edit_title()} - Sailor CMS</title>
</svelte:head>

<div class="container mx-auto flex flex-col gap-8 px-6 pb-10">
  <Header
    title={data.isCreateMode
      ? m.users_create_title()
      : saved.name || saved.email || m.users_edit_title()}
    description={data.isCreateMode
      ? m.users_create_card_description()
      : m.users_edit_card_description()}
    submitting={saving}
  >
    {#snippet eyebrow()}
      <EditorEyebrow back={{ label: m.nav_users(), href: '/sailor/users' }} />
    {/snippet}
    {#snippet meta()}
      {#if data.targetUser}
        {@const user = data.targetUser}
        <div class="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span class="flex items-center gap-2">
            <UserAvatar name={user.name || user.email} highlight={isMe} class="size-6" />
            <Badge variant="secondary" class={getRoleColor(user.role || '')}>
              {user.role || m.users_summary_role_not_set()}
            </Badge>
          </span>
          <span>{m.users_summary_member_since()} {since(user.created_at)}</span>
          <span>{m.users_summary_last_updated()} {since(user.updated_at)}</span>
          <button
            type="button"
            class="hover:text-foreground flex items-center gap-1.5"
            title={user.id}
            onclick={() => copyUserId(user.id)}
          >
            {m.users_summary_user_id()}
            <code class="text-xs">{shortenUserId(user.id)}</code>
            <Copy class="size-3.5" />
          </button>
        </div>
      {/if}
    {/snippet}
    {#snippet primary()}
      {#if data.isCreateMode}
        <Button
          type="submit"
          form="user-form"
          size="lg"
          class="px-4 font-semibold"
          disabled={saving}
        >
          {#if saving}<WakeLoader label={m.common_creating()} />{:else}<UserPlus />{/if}
          {m.users_create_button()}
        </Button>
      {/if}
    {/snippet}
  </Header>

  <div class="flex w-full max-w-4xl flex-col gap-8">
    <form id="user-form" class="flex flex-col gap-8" onsubmit={submit}>
      <SettingsCard description={data.isCreateMode ? m.users_help_account_setup_text() : undefined}>
        <SettingRow id="name" label={m.users_field_name()}>
          <Input
            id="name"
            bind:value={values.name}
            placeholder={m.users_field_name_placeholder()}
            autocomplete="off"
            required
          />
        </SettingRow>
        <SettingRow id="email" label={m.users_field_email()}>
          <Input
            id="email"
            type="email"
            bind:value={values.email}
            placeholder={m.users_field_email_placeholder()}
            autocomplete="off"
            required
          />
        </SettingRow>
        <SettingRow id="role" label={m.users_field_role()} hint={selectedRole?.description}>
          <Select.Root
            type="single"
            value={values.role}
            onValueChange={(value) => (values.role = value || 'user')}
          >
            <Select.Trigger id="role" class="w-full">
              {selectedRole?.label ?? m.users_select_role()}
            </Select.Trigger>
            <Select.Content>
              {#each roleOptions as option (option.value)}
                <Select.Item value={option.value}>
                  <div class="flex flex-col">
                    <span class="font-medium">{option.label}</span>
                    <span class="text-muted-foreground text-xs">{option.description}</span>
                  </div>
                </Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        </SettingRow>
      </SettingsCard>

      <SettingsCard>
        <SettingRow
          id="password"
          label={data.isCreateMode ? m.users_field_password() : m.users_field_new_password()}
          hint={data.isCreateMode
            ? m.users_field_password_create_help()
            : m.users_field_password_edit_help()}
        >
          <Input
            id="password"
            type="password"
            bind:value={password}
            placeholder={data.isCreateMode
              ? m.users_field_password_create_placeholder()
              : m.users_field_password_edit_placeholder()}
            autocomplete="new-password"
            required={data.isCreateMode}
          />
        </SettingRow>
        <SettingRow
          id="confirmPassword"
          label={data.isCreateMode
            ? m.users_field_confirm_password()
            : m.users_field_confirm_new_password()}
        >
          <Input
            id="confirmPassword"
            type="password"
            bind:value={confirmPassword}
            placeholder={data.isCreateMode
              ? m.users_field_confirm_password_create_placeholder()
              : m.users_field_confirm_password_edit_placeholder()}
            autocomplete="new-password"
            required={data.isCreateMode || password !== ''}
            aria-invalid={mismatch}
          />
          {#if mismatch}
            <p class="text-destructive text-[13px]">{m.toast_passwords_no_match()}</p>
          {/if}
        </SettingRow>
      </SettingsCard>
    </form>

    {#if data.targetUser && !isMe}
      <SettingsCard title={m.users_danger_zone()} danger>
        <SettingRow label={m.users_delete_button()} hint={m.users_danger_description()}>
          <Button
            variant="destructive"
            class="self-start"
            onclick={() => (deleteDialogOpen = true)}
          >
            <Trash2 />{m.users_delete_button()}
          </Button>
        </SettingRow>
      </SettingsCard>
    {/if}
  </div>
</div>

<SaveBar {dirty} {saving} onSave={() => save()} onDiscard={discard} />

<!-- Deleting a user hands their content to someone else, or deletes it with them -->
<ConfirmDialog
  bind:open={deleteDialogOpen}
  title={m.users_delete_dialog_title()}
  description={m.users_delete_dialog_description({
    name: data.targetUser?.name || m.common_user_singular()
  })}
  confirmLabel={m.users_delete_button()}
  destructive
  isLoading={deleteLoading}
  onConfirm={deleteUser}
>
  <TransferContentField
    bind:value={adoptingUserId}
    candidates={data.availableUsers ?? []}
    deleteHint={m.users_transfer_will_delete()}
  />
</ConfirmDialog>

<!-- Removing your own admin role -->
<ConfirmDialog
  bind:open={roleChangeWarningOpen}
  title={m.users_role_warning_title()}
  description={m.users_role_warning_description()}
  body={m.users_role_warning_confirm()}
  confirmLabel={m.users_role_warning_button()}
  destructive
  onConfirm={confirmRoleChange}
>
  <ul class="text-muted-foreground flex list-disc flex-col gap-1 pl-5">
    <li>{m.users_role_warning_li1()}</li>
    <li>{m.users_role_warning_li2()}</li>
    <li>{m.users_role_warning_li3()}</li>
    <li>{m.users_role_warning_li4()}</li>
  </ul>
</ConfirmDialog>
