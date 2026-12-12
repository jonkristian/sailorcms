<script lang="ts">
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import Field from '../Field.svelte';
  import CopyValue from '../CopyValue.svelte';
  import EmptyState from '../EmptyState.svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import SettingsCard from './SettingsCard.svelte';
  import SettingRow from './SettingRow.svelte';
  import { TOKEN_SCOPES, type TokenScope } from 'sailorcms/core/permissions';
  import { listMyTokens, createMyToken, revokeMyToken } from 'sailorcms/remote/tokens.remote';
  import { confirm } from 'sailorcms/core/ui/confirm.svelte';
  import { toast } from 'sailorcms/core/ui/toast';
  import { formatDate } from 'sailorcms/core/utils/date';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { m } from '$sailor/i18n';

  /** Personal access tokens for MCP clients, which act as the signed-in user. */
  let { mcpUrl }: { mcpUrl: string } = $props();

  const tokens = listMyTokens();

  const SCOPE_LABELS: Record<TokenScope, () => string> = {
    'content:read': m.account_tokens_scope_content_read,
    'content:write': m.account_tokens_scope_content_write,
    'content:publish': m.account_tokens_scope_content_publish,
    'files:read': m.account_tokens_scope_files_read,
    'files:write': m.account_tokens_scope_files_write,
    'files:delete': m.account_tokens_scope_files_delete
  };

  const EXPIRY_OPTIONS = $derived([
    { value: '30', label: m.account_tokens_expires_days({ days: 30 }) },
    { value: '90', label: m.account_tokens_expires_days({ days: 90 }) },
    { value: '365', label: m.account_tokens_expires_days({ days: 365 }) },
    { value: 'never', label: m.account_tokens_expires_never() }
  ]);

  const newForm = () => ({
    name: '',
    scopes: ['content:read'] as TokenScope[],
    expiry: '90'
  });
  let creating = $state(false);
  let form = $state(newForm());
  let submitting = $state(false);
  /** The new token's secret, shown once after creation. */
  let secret = $state<string | null>(null);

  const claudeCommand = $derived(
    secret
      ? `claude mcp add --transport http sailor ${mcpUrl} --header "Authorization: Bearer ${secret}"`
      : ''
  );

  function toggleScope(scope: TokenScope, on: boolean) {
    form.scopes = on ? [...form.scopes, scope] : form.scopes.filter((s) => s !== scope);
  }

  function openCreate() {
    form = newForm();
    secret = null;
    creating = true;
  }

  async function create() {
    submitting = true;
    try {
      const result = await createMyToken({
        name: form.name,
        scopes: form.scopes,
        expiresInDays: form.expiry === 'never' ? null : Number(form.expiry)
      });
      secret = result.secret;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      submitting = false;
    }
  }

  async function revoke(token: { id: string; name: string }) {
    const ok = await confirm({
      title: m.account_tokens_revoke(),
      body: m.account_tokens_revoke_confirm({ name: token.name }),
      confirmLabel: m.account_tokens_revoke(),
      destructive: true
    });
    if (!ok) return;
    await revokeMyToken({ id: token.id });
    toast.success(m.account_tokens_revoked());
  }

  function usage(token: { lastUsedAt: Date | null; expiresAt: Date | null }): string {
    const locale = getUserLocale();
    const used = token.lastUsedAt
      ? m.account_tokens_last_used({ date: formatDate(token.lastUsedAt, locale) })
      : m.account_tokens_never_used();
    if (!token.expiresAt) return used;
    const expiry =
      token.expiresAt.getTime() <= Date.now()
        ? m.account_tokens_expired()
        : m.account_tokens_expires_on({ date: formatDate(token.expiresAt, locale) });
    return `${used} · ${expiry}`;
  }
</script>

<SettingsCard
  title={m.account_tokens_title()}
  description={m.account_tokens_description({ url: mcpUrl })}
>
  {#each tokens.current ?? [] as token (token.id)}
    <SettingRow label={token.name} hint={`${token.prefix}… · ${usage(token)}`}>
      <div class="flex items-start gap-3">
        <div class="flex min-w-0 flex-1 flex-wrap gap-2">
          {#each token.scopes as scope (scope)}
            <Badge variant="secondary">{SCOPE_LABELS[scope]()}</Badge>
          {/each}
        </div>
        <IconAction icon={Trash2} label={m.account_tokens_revoke()} onclick={() => revoke(token)} />
      </div>
    </SettingRow>
  {:else}
    <EmptyState inline text={m.account_tokens_empty()} class="p-4" />
  {/each}
  <div class="p-4">
    <Button variant="outline" onclick={openCreate}><Plus />{m.account_tokens_new()}</Button>
  </div>
</SettingsCard>

<Dialog.Root bind:open={creating}>
  <Dialog.Content>
    {#if secret}
      <Dialog.Header>
        <Dialog.Title>{m.account_tokens_created_title()}</Dialog.Title>
        <Dialog.Description>{m.account_tokens_created_description()}</Dialog.Description>
      </Dialog.Header>
      <div class="flex flex-col gap-4">
        {@render copyable(secret)}
        <Field label={m.account_tokens_command_label()}>
          {@render copyable(claudeCommand)}
        </Field>
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => (creating = false)}>{m.common_close()}</Button>
      </Dialog.Footer>
    {:else}
      <Dialog.Header>
        <Dialog.Title>{m.account_tokens_new()}</Dialog.Title>
      </Dialog.Header>
      <div class="flex flex-col gap-6">
        <Field id="token-name" label={m.account_tokens_field_name()}>
          <Input
            id="token-name"
            bind:value={form.name}
            placeholder={m.account_tokens_field_name_placeholder()}
          />
        </Field>
        <fieldset class="flex flex-col gap-2">
          <legend class="pb-2 text-sm font-semibold">{m.account_tokens_field_scopes()}</legend>
          {#each TOKEN_SCOPES as scope (scope)}
            <label class="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.scopes.includes(scope)}
                onCheckedChange={(on) => toggleScope(scope, on)}
              />
              {SCOPE_LABELS[scope]()}
            </label>
          {/each}
        </fieldset>
        <Field label={m.account_tokens_field_expires()}>
          <Select.Root type="single" bind:value={form.expiry}>
            <Select.Trigger class="w-full">
              {EXPIRY_OPTIONS.find((o) => o.value === form.expiry)?.label}
            </Select.Trigger>
            <Select.Content>
              {#each EXPIRY_OPTIONS as option (option.value)}
                <Select.Item value={option.value}>{option.label}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        </Field>
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => (creating = false)}>{m.common_cancel()}</Button>
        <Button onclick={create} disabled={submitting || form.scopes.length === 0}>
          {#if submitting}<WakeLoader label={m.common_create()} />{/if}
          {m.common_create()}
        </Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>

{#snippet copyable(text: string)}
  <CopyValue value={text} label={m.account_tokens_copy()} copied={m.account_tokens_copied()} />
{/snippet}
