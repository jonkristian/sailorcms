<script lang="ts">
  import AuthCard from '../(components)/AuthCard.svelte';
  import { goto } from '$app/navigation';
  import { authClient } from 'sailorcms/core/auth';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import PasswordStrength from 'sailorcms/components/sailor/PasswordStrength.svelte';
  import Turnstile from 'sailorcms/utils/turnstile/Turnstile.svelte';
  import { m } from '$sailor/i18n';

  let { data }: { data: { hasGitHubOAuth: boolean } } = $props();
  let email = $state('');
  let name = $state('');
  let password = $state('');
  let confirmPassword = $state('');
  let turnstileToken = $state('');
  let error = $state('');
  let loading = $state(false);

  async function handleSubmit(event: Event) {
    event.preventDefault();
    error = '';
    loading = true;

    // Basic validation
    if (!email || !name || !password || !confirmPassword) {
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
      const result = await authClient.signUp.email(
        { email, name, password },
        {
          headers: turnstileToken ? { 'x-captcha-response': turnstileToken } : undefined
        }
      );

      const successUrl = '/sailor/auth/login?message=account-created';
      if (result && result.data && 'user' in result.data) {
        goto(successUrl);
      } else if (
        result &&
        'user' in result &&
        result.user &&
        typeof result.user === 'object' &&
        'id' in result.user
      ) {
        goto(successUrl);
      } else {
        error = result?.error?.message || m.auth_signup_failed();
      }
    } catch (e) {
      error = m.auth_signup_error_generic();
      console.error('Signup error:', e);
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>{m.auth_signup_page_title()} - Sailor CMS</title>
</svelte:head>

<AuthCard
  title={m.auth_signup_welcome()}
  subtitle={m.auth_signup_subtitle()}
  {error}
  onGitHub={data?.hasGitHubOAuth
    ? () => authClient.signIn.social({ provider: 'github' })
    : undefined}
  link={{ href: '/sailor/auth/login', label: m.auth_signup_have_account() }}
>
  <form method="POST" onsubmit={handleSubmit} class="flex flex-col gap-4">
    <div class="flex flex-col gap-2">
      <Label for="name">{m.auth_field_name()}</Label>
      <Input
        id="name"
        name="name"
        type="text"
        placeholder={m.auth_field_name_placeholder()}
        required
        bind:value={name}
      />
    </div>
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
    <div class="flex flex-col gap-2">
      <Label for="password">{m.auth_field_password()}</Label>
      <Input
        id="password"
        name="password"
        type="password"
        placeholder={m.auth_field_password_placeholder()}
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
        required
        bind:value={confirmPassword}
        aria-invalid={!!confirmPassword && password !== confirmPassword}
      />
    </div>
    <Turnstile bind:token={turnstileToken} />
    <Button type="submit" class="w-full" disabled={loading}>
      {loading ? m.auth_signup_creating() : m.auth_signup_button()}
    </Button>
  </form>
</AuthCard>
