<script lang="ts">
  import AuthCard from '../(components)/AuthCard.svelte';
  import { authClient } from 'sailorcms/core/auth';
  import { page } from '$app/state';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import Turnstile from 'sailorcms/utils/turnstile/Turnstile.svelte';
  import { m } from '$sailor/i18n';

  let email = $state('');
  let turnstileToken = $state('');
  let error = $state('');
  let sent = $state(false);
  let loading = $state(false);

  async function handleSubmit(event: Event) {
    event.preventDefault();
    error = '';
    loading = true;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      error = m.auth_error_invalid_email();
      loading = false;
      return;
    }

    try {
      const result = await authClient.requestPasswordReset(
        {
          email,
          redirectTo: `${page.url.origin}/sailor/auth/reset-password`
        },
        {
          headers: turnstileToken ? { 'x-captcha-response': turnstileToken } : undefined
        }
      );

      if (result?.error) {
        error = result.error.message || m.auth_forgot_error_generic();
      } else {
        sent = true;
      }
    } catch (e) {
      console.error('Forgot password error:', e);
      error = m.auth_forgot_error_generic();
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>{m.auth_forgot_page_title()} - Sailor CMS</title>
</svelte:head>

<AuthCard
  title={m.auth_forgot_welcome()}
  subtitle={m.auth_forgot_subtitle()}
  notice={sent ? m.auth_forgot_success() : undefined}
  {error}
  link={{ href: '/sailor/auth/login', label: m.auth_forgot_back_to_login() }}
>
  {#if !sent}
    <form onsubmit={handleSubmit} class="flex flex-col gap-4">
      <div class="flex flex-col gap-2">
        <Label for="email">{m.auth_field_email()}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          placeholder={m.auth_field_email_placeholder()}
          required
          bind:value={email}
        />
      </div>
      <Turnstile bind:token={turnstileToken} />
      <Button type="submit" class="w-full" disabled={loading}>
        {loading ? m.auth_forgot_sending() : m.auth_forgot_button()}
      </Button>
    </form>
  {/if}
</AuthCard>
