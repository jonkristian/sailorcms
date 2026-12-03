<script lang="ts">
  import AuthCard from '../(components)/AuthCard.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { authClient } from 'sailorcms/core/auth';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import PasswordStrength from 'sailorcms/components/sailor/PasswordStrength.svelte';
  import { m } from '$sailor/i18n';

  let password = $state('');
  let confirmPassword = $state('');
  let error = $state('');
  let loading = $state(false);

  const token = $derived(page.url.searchParams.get('token'));
  const linkError = $derived(page.url.searchParams.get('error'));

  async function handleSubmit(event: Event) {
    event.preventDefault();
    error = '';
    loading = true;

    if (!token) {
      error = m.auth_reset_no_token();
      loading = false;
      return;
    }
    if (!password || !confirmPassword) {
      error = m.auth_error_fill_all_fields();
      loading = false;
      return;
    }
    if (password !== confirmPassword) {
      error = m.toast_passwords_no_match();
      loading = false;
      return;
    }
    if (password.length < 8) {
      error = m.auth_signup_password_too_short();
      loading = false;
      return;
    }

    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      if (result?.error) {
        error = result.error.message || m.auth_reset_error_generic();
      } else {
        goto('/sailor/auth/login?message=password-reset');
      }
    } catch (e) {
      console.error('Reset password error:', e);
      error = m.auth_reset_error_generic();
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>{m.auth_reset_page_title()} - Sailor CMS</title>
</svelte:head>

<AuthCard
  title={m.auth_reset_welcome()}
  subtitle={m.auth_reset_subtitle()}
  error={error ||
    (linkError ? m.auth_reset_invalid_token() : !token ? m.auth_reset_no_token() : undefined)}
  link={{ href: '/sailor/auth/login', label: m.auth_forgot_back_to_login() }}
>
  {#if linkError || !token}
    <Button href="/sailor/auth/forgot-password" variant="outline" class="w-full">
      {m.auth_reset_request_new()}
    </Button>
  {:else}
    <form onsubmit={handleSubmit} class="flex flex-col gap-4">
      <div class="flex flex-col gap-2">
        <Label for="password">{m.auth_field_password()}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          placeholder={m.auth_field_password_placeholder()}
          autocomplete="new-password"
          required
          bind:value={password}
        />
        <PasswordStrength {password} />
      </div>
      <div class="flex flex-col gap-2">
        <Label for="confirmPassword">{m.auth_field_confirm_password()}</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          placeholder={m.auth_field_confirm_password_placeholder()}
          autocomplete="new-password"
          required
          bind:value={confirmPassword}
          aria-invalid={!!confirmPassword && password !== confirmPassword}
        />
      </div>
      <Button type="submit" class="w-full" disabled={loading}>
        {loading ? m.auth_reset_resetting() : m.auth_reset_button()}
      </Button>
    </form>
  {/if}
</AuthCard>
