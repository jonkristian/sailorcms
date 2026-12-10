<script lang="ts">
  import { untrack } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import Globe from '@lucide/svelte/icons/globe';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import Copy from '@lucide/svelte/icons/copy';
  import Plus from '@lucide/svelte/icons/plus';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Key from '@lucide/svelte/icons/key';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import GithubIcon from 'sailorcms/components/sailor/icons/GithubIcon.svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import PasswordStrength from 'sailorcms/components/sailor/PasswordStrength.svelte';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import SettingsCard from 'sailorcms/components/sailor/settings/SettingsCard.svelte';
  import SettingRow from 'sailorcms/components/sailor/settings/SettingRow.svelte';
  import SaveBar from 'sailorcms/components/sailor/settings/SaveBar.svelte';
  import AccessTokens from 'sailorcms/components/sailor/settings/AccessTokens.svelte';
  import { postAction } from 'sailorcms/components/sailor/settings/post-action';
  import { toast } from 'sailorcms/core/ui/toast';
  import { authClient } from 'sailorcms/core/auth';
  import { formatDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { getRoleColor, copyUserId, shortenUserId } from 'sailorcms/core/utils/user';
  import { m } from '$sailor/i18n';

  const { data } = $props();

  type Profile = { name: string; language: string; date_format: string };
  const initialProfile = (): Profile => ({
    name: data.user.name || '',
    language: data.user.preferences?.language || 'auto',
    date_format: data.user.preferences?.date_format || 'auto'
  });
  let saved = $state<Profile>(untrack(initialProfile));
  let values = $state<Profile>(untrack(initialProfile));
  const dirty = $derived(
    (Object.keys(values) as (keyof Profile)[]).some((key) => values[key] !== saved[key])
  );
  let saving = $state(false);

  // Passwords are a one-off action with their own button, so they stay out of the save bar
  let passwords = $state({ current: '', next: '', confirm: '' });
  let changingPassword = $state(false);
  const passwordsMismatch = $derived(!!passwords.confirm && passwords.next !== passwords.confirm);
  const canChangePassword = $derived(
    !!passwords.current && !!passwords.next && !!passwords.confirm && !passwordsMismatch
  );

  // UI language options: only those with translations.
  const LANGUAGE_OPTIONS = $derived([
    { value: 'auto', label: m.account_field_language_auto() },
    { value: 'en', label: 'English' },
    { value: 'nb-NO', label: 'Norsk (bokmål)' }
  ]);

  // Date format options, separate from UI language so users can pick a regional format
  // without changing UI strings. Labels self-identify so they read in any UI locale.
  const DATE_FORMAT_OPTIONS = $derived([
    { value: 'auto', label: m.account_field_date_format_auto() },
    { value: 'en-US', label: 'English (US) · May 1, 2026' },
    { value: 'en-GB', label: 'English (UK) · 1 May 2026' },
    { value: 'nb-NO', label: 'Norsk (bokmål) · 1. mai 2026' },
    { value: 'de-DE', label: 'Deutsch · 1. Mai 2026' },
    { value: 'fr-FR', label: 'Français · 1 mai 2026' },
    { value: 'sv-SE', label: 'Svenska · 1 maj 2026' },
    { value: 'es-ES', label: 'Español · 1 may 2026' }
  ]);

  async function save() {
    saving = true;
    try {
      const result = await postAction('update', {
        name: values.name,
        language: values.language,
        date_format: values.date_format
      });
      if (result.ok) {
        saved = { ...values };
        toast.success(m.account_update_success());
        await refreshAll();
      } else {
        toast.error(result.error || m.account_update_failed());
      }
    } catch {
      toast.error(m.account_update_failed());
    } finally {
      saving = false;
    }
  }

  async function changePassword() {
    changingPassword = true;
    try {
      // The action requires a name; send the saved one so unsaved profile edits stay pending
      const result = await postAction('update', {
        name: saved.name,
        currentPassword: passwords.current,
        newPassword: passwords.next,
        confirmPassword: passwords.confirm
      });
      if (result.ok) {
        passwords = { current: '', next: '', confirm: '' };
        toast.success(m.account_update_success());
        await refreshAll();
      } else {
        toast.error(result.error || m.account_update_failed());
      }
    } catch {
      toast.error(m.account_update_failed());
    } finally {
      changingPassword = false;
    }
  }

  const getProviderIcon = (provider: string) => {
    switch (provider) {
      case 'github':
        return GithubIcon;
      default:
        return Globe;
    }
  };

  const getProviderName = (provider: string) => {
    switch (provider) {
      case 'github':
        return 'GitHub';
      case 'google':
        return 'Google';
      default:
        return provider.charAt(0).toUpperCase() + provider.slice(1);
    }
  };

  const connectedLabel = (createdAt: Date | string | null | undefined) =>
    createdAt
      ? m.account_oauth_connected({ date: formatDate(createdAt, getUserLocale()) })
      : m.account_oauth_connected_recently();

  const showConnected = $derived(
    data.oauthAccounts.length > 0 ||
      data.connectableProviders.length > 0 ||
      data.unconfiguredProviders.length > 0
  );

  let connecting = $state(false);
  let selectedAccount = $state<any>(null);
  let pendingConnect = $state<(typeof data.connectableProviders)[number] | null>(null);
  let unlinkConfirming = $state(false);
  let unlinking = $state(false);

  async function handleConnect(providerId: string, scope: string) {
    connecting = true;
    try {
      await authClient.linkSocial({
        provider: providerId,
        // Empty scope = sign-in only (no extra grants). Passing `['']` would
        // send Better Auth a literal empty scope and break the OAuth URL.
        scopes: scope ? [scope] : undefined,
        callbackURL: '/sailor/account'
      });
    } catch (e) {
      console.error('OAuth connect error:', e);
      toast.error(m.account_mail_connect_error());
      connecting = false;
    }
  }

  async function handleUnlink(providerId: string, accountId: string) {
    unlinking = true;
    try {
      // better-auth ≤1.6 requires `providerId` on unlink-account; 1.7 dropped it
      // from the schema (accountId alone identifies the row) and no longer types
      // it. Sending both keeps either peer version working (the endpoint strips
      // unknown keys), and the cast keeps it typing against both.
      const res = await authClient.unlinkAccount({ providerId, accountId } as Parameters<
        typeof authClient.unlinkAccount
      >[0]);
      // Better Auth's unlink-account endpoint refuses to remove the user's
      // last remaining account (FAILED_TO_UNLINK_LAST_ACCOUNT). Surface that
      // server-side message rather than a generic error so the admin knows
      // they need another auth method first.
      if ((res as any)?.error) {
        toast.error((res as any).error.message ?? m.account_oauth_unlink_error());
      } else {
        toast.success(m.account_oauth_unlink_success({ provider: getProviderName(providerId) }));
        selectedAccount = null;
        unlinkConfirming = false;
        await refreshAll();
      }
    } catch (e) {
      console.error('OAuth unlink error:', e);
      toast.error(m.account_oauth_unlink_error());
    } finally {
      unlinking = false;
    }
  }
</script>

<svelte:head>
  <title>{m.account_page_title()} - Sailor CMS</title>
</svelte:head>

{#snippet purposeBadges(purposes: { signIn?: boolean; mail?: boolean })}
  <div class="flex flex-wrap gap-1">
    {#if purposes.signIn}
      <Badge variant="secondary">{m.account_oauth_purpose_signin()}</Badge>
    {/if}
    {#if purposes.mail}
      <Badge variant="secondary">{m.account_oauth_purpose_mail()}</Badge>
    {/if}
  </div>
{/snippet}

<div class="container mx-auto flex flex-col gap-8 px-6 pb-10">
  <Header title={m.account_page_title()} description={m.account_page_description()} />

  <div class="flex max-w-4xl flex-col gap-8">
    <SettingsCard
      title={m.account_profile_card_title()}
      description={m.account_profile_card_description()}
    >
      <SettingRow id="name" label={m.account_field_name()}>
        <Input
          id="name"
          bind:value={values.name}
          placeholder={m.account_field_name_placeholder()}
          required
        />
      </SettingRow>
      <SettingRow id="email" label={m.account_field_email()} hint={m.account_field_email_help()}>
        <Input id="email" type="email" value={data.user?.email || ''} disabled />
        <p class="text-muted-foreground flex items-center gap-1.5 text-[13px]">
          {#if data.user?.email_verified}
            <CircleCheck class="text-success size-3.5" />{m.account_overview_email_verified()}
          {:else}
            <CircleAlert class="size-3.5" />{m.account_overview_email_unverified()}
          {/if}
        </p>
      </SettingRow>
      <SettingRow
        id="language"
        label={m.account_field_language()}
        hint={m.account_field_language_help()}
      >
        <Select.Root
          type="single"
          value={values.language}
          onValueChange={(v) => (values.language = v ?? values.language)}
        >
          <Select.Trigger id="language" class="w-full">
            {LANGUAGE_OPTIONS.find((o) => o.value === values.language)?.label ?? values.language}
          </Select.Trigger>
          <Select.Content>
            {#each LANGUAGE_OPTIONS as opt (opt.value)}
              <Select.Item value={opt.value}>{opt.label}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </SettingRow>
      <SettingRow
        id="date_format"
        label={m.account_field_date_format()}
        hint={m.account_field_date_format_help()}
      >
        <Select.Root
          type="single"
          value={values.date_format}
          onValueChange={(v) => (values.date_format = v ?? values.date_format)}
        >
          <Select.Trigger id="date_format" class="w-full">
            {DATE_FORMAT_OPTIONS.find((o) => o.value === values.date_format)?.label ??
              values.date_format}
          </Select.Trigger>
          <Select.Content>
            {#each DATE_FORMAT_OPTIONS as opt (opt.value)}
              <Select.Item value={opt.value}>{opt.label}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </SettingRow>
    </SettingsCard>

    {#if data.hasCredentialAccount}
      <SettingsCard title={m.account_change_password()}>
        <SettingRow id="currentPassword" label={m.account_field_current_password()}>
          <Input
            id="currentPassword"
            type="password"
            bind:value={passwords.current}
            placeholder={m.account_field_current_password_placeholder()}
            autocomplete="current-password"
          />
        </SettingRow>
        <SettingRow id="newPassword" label={m.account_field_new_password()}>
          <Input
            id="newPassword"
            type="password"
            bind:value={passwords.next}
            placeholder={m.account_field_new_password_placeholder()}
            autocomplete="new-password"
          />
          {#if passwords.next}
            <PasswordStrength password={passwords.next} />
          {/if}
        </SettingRow>
        <SettingRow id="confirmPassword" label={m.account_field_confirm_password()}>
          <Input
            id="confirmPassword"
            type="password"
            bind:value={passwords.confirm}
            placeholder={m.account_field_confirm_password_placeholder()}
            autocomplete="new-password"
            aria-invalid={passwordsMismatch || undefined}
          />
          {#if passwordsMismatch}
            <p class="text-destructive text-[13px]">{m.account_passwords_no_match()}</p>
          {/if}
          <Button
            variant="outline"
            class="self-start"
            onclick={changePassword}
            disabled={!canChangePassword || changingPassword}
          >
            {#if changingPassword}<WakeLoader label={m.common_saving()} />{:else}<Key />{/if}
            {m.account_change_password()}
          </Button>
        </SettingRow>
      </SettingsCard>
    {/if}

    {#if showConnected}
      <SettingsCard
        title={m.account_connected_accounts_title()}
        description={m.account_connected_accounts_description()}
      >
        {#each data.oauthAccounts as account (account.id)}
          <SettingRow
            label={getProviderName(account.provider_id)}
            hint={account.providerEmail ?? connectedLabel(account.created_at)}
          >
            <div class="flex items-center gap-3">
              <div class="min-w-0 flex-1">{@render purposeBadges(account.purposes)}</div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={account.providerEmail ?? getProviderName(account.provider_id)}
                onclick={() => (selectedAccount = account)}
              >
                <ChevronRight />
              </Button>
            </div>
          </SettingRow>
        {/each}

        {#if data.connectableProviders.length > 0 || data.unconfiguredProviders.length > 0}
          <div class="flex flex-col items-start gap-3 px-5 py-4">
            {#if data.connectableProviders.length > 0}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger>
                  {#snippet child({ props })}
                    <Button {...props} variant="outline">
                      <Plus />{m.account_connect_dropdown_trigger()}<ChevronDown
                        class="opacity-60"
                      />
                    </Button>
                  {/snippet}
                </DropdownMenu.Trigger>
                <DropdownMenu.Content align="start">
                  {#each data.connectableProviders as cp (cp.providerId)}
                    {@const ProviderIcon = getProviderIcon(cp.providerId)}
                    <DropdownMenu.Item onSelect={() => (pendingConnect = cp)}>
                      <ProviderIcon />
                      {m.account_mail_connect_cta({ provider: getProviderName(cp.providerId) })}
                    </DropdownMenu.Item>
                  {/each}
                </DropdownMenu.Content>
              </DropdownMenu.Root>
            {:else}
              <p class="text-muted-foreground text-[13px]">
                {m.account_connect_unconfigured_hint({
                  providers: data.unconfiguredProviders.map(getProviderName).join(', ')
                })}
              </p>
            {/if}
          </div>
        {/if}
      </SettingsCard>
    {/if}

    {#if data.mcpUrl}
      <AccessTokens mcpUrl={data.mcpUrl} />
    {/if}

    <SettingsCard title={m.account_overview_title()} description={m.account_overview_description()}>
      <SettingRow label={m.account_user_id()}>
        <div class="flex items-center gap-1">
          <code class="bg-muted rounded px-2 py-1 text-xs"
            >{shortenUserId(data.user?.id || '')}</code
          >
          <Button
            variant="ghost"
            size="icon"
            aria-label={m.account_user_id()}
            onclick={() => copyUserId(data.user?.id || '')}
          >
            <Copy />
          </Button>
        </div>
      </SettingRow>
      <SettingRow label={m.users_field_role()}>
        <Badge class={['self-start', getRoleColor(data.user?.role || '')]}>
          {data.user?.role || m.account_role_not_set()}
        </Badge>
      </SettingRow>
      {#if !data.hasCredentialAccount}
        <SettingRow label={m.account_oauth_title()}>
          <p class="text-sm">
            {m.account_oauth_description({
              providers: data.oauthAccounts
                .map((account: { provider_id: string }) => getProviderName(account.provider_id))
                .join(', ')
            })}
          </p>
        </SettingRow>
      {/if}
      <SettingRow label={m.account_member_since()}>
        <p class="text-sm">
          {data.user?.created_at ? formatDate(data.user.created_at, getUserLocale()) : 'N/A'}
        </p>
      </SettingRow>
      <SettingRow label={m.common_updated()}>
        <p class="text-sm">
          {data.user?.updated_at ? formatDate(data.user.updated_at, getUserLocale()) : 'N/A'}
        </p>
      </SettingRow>
    </SettingsCard>
  </div>
</div>

<SaveBar {dirty} {saving} onSave={save} onDiscard={() => (values = { ...saved })} />

<Dialog.Root
  open={selectedAccount !== null}
  onOpenChange={(o) => {
    if (!o) {
      selectedAccount = null;
      unlinkConfirming = false;
    }
  }}
>
  <Dialog.Content>
    {#if selectedAccount}
      {@const acc = selectedAccount}
      {@const AccIcon = getProviderIcon(acc.provider_id)}
      <Dialog.Header>
        <Dialog.Title class="flex items-center gap-2">
          <AccIcon class="size-5" />
          {acc.providerEmail ?? getProviderName(acc.provider_id)}
        </Dialog.Title>
        <Dialog.Description>
          {acc.providerEmail ? `${getProviderName(acc.provider_id)} · ` : ''}{connectedLabel(
            acc.created_at
          )}
        </Dialog.Description>
      </Dialog.Header>

      <div class="flex flex-col gap-4 py-2">
        <div class="flex flex-col gap-2">
          <p class="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            {m.account_oauth_purposes_label()}
          </p>
          {@render purposeBadges(acc.purposes)}
        </div>

        {#if acc.purposes.mail && acc.purposes.mailScope}
          <div class="flex flex-col items-start gap-2">
            <p class="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {m.account_oauth_purpose_mail()}
            </p>
            <Button
              variant="outline"
              size="sm"
              onclick={() => handleConnect(acc.provider_id, acc.purposes.mailScope)}
              disabled={connecting}
            >
              {#if connecting}<WakeLoader />{/if}
              {m.account_mail_reconnect()}
            </Button>
          </div>
        {/if}
      </div>

      <Dialog.Footer class="gap-2 sm:gap-2">
        {#if unlinkConfirming}
          <Button variant="outline" disabled={unlinking} onclick={() => (unlinkConfirming = false)}>
            {m.common_cancel()}
          </Button>
          <Button
            variant="destructive"
            disabled={unlinking}
            onclick={() => handleUnlink(acc.provider_id, acc.account_id)}
          >
            {#if unlinking}<WakeLoader />{/if}
            {unlinking ? m.account_oauth_unlinking() : m.account_oauth_unlink_confirm()}
          </Button>
        {:else}
          <Button variant="outline" onclick={() => (selectedAccount = null)}>
            {m.common_close()}
          </Button>
          <Button variant="destructive" onclick={() => (unlinkConfirming = true)}>
            {m.account_oauth_unlink()}
          </Button>
        {/if}
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<!--
  Confirmation step before redirecting to the OAuth consent screen. Tells the
  admin in product terms (sign-in / mail) what this link will grant, rather
  than leaving Google's scope-language consent screen as the first signal.
-->
<Dialog.Root
  open={pendingConnect !== null}
  onOpenChange={(o) => {
    if (!o) pendingConnect = null;
  }}
>
  <Dialog.Content>
    {#if pendingConnect}
      {@const cp = pendingConnect}
      {@const CpIcon = getProviderIcon(cp.providerId)}
      <Dialog.Header>
        <Dialog.Title class="flex items-center gap-2">
          <CpIcon class="size-5" />
          {m.account_mail_connect_cta({ provider: getProviderName(cp.providerId) })}
        </Dialog.Title>
        <Dialog.Description>
          {m.account_connect_dialog_description({ provider: getProviderName(cp.providerId) })}
        </Dialog.Description>
      </Dialog.Header>

      <div class="flex flex-col gap-2 py-2">
        <p class="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {m.account_oauth_purposes_label()}
        </p>
        {@render purposeBadges(cp.purposes)}
      </div>

      <Dialog.Footer>
        <Button variant="outline" onclick={() => (pendingConnect = null)}>
          {m.common_cancel()}
        </Button>
        <Button onclick={() => handleConnect(cp.providerId, cp.scope)} disabled={connecting}>
          {#if connecting}<WakeLoader />{/if}
          {connecting ? m.common_saving() : m.account_connect_dialog_continue()}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
