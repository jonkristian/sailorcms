<script lang="ts">
  import AuthCard from '../(components)/AuthCard.svelte';
  import { page } from '$app/state';
  import { authClient } from 'sailorcms/core/auth';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import Turnstile from 'sailorcms/utils/turnstile/Turnstile.svelte';
  import { m } from '$sailor/i18n';

  let { data } = $props();
  let email = $state('');
  let password = $state('');
  let turnstileToken = $state('');
  let error = $state('');
  let loading = $state(false);

  // Only known notices, so a link can't put its own text on the sign-in page
  const notices: Record<string, () => string> = {
    'account-created': m.auth_signup_account_created,
    'password-reset': m.auth_reset_success_message,
    'registration-closed': m.auth_registration_closed
  };
  const notice = $derived(notices[page.url.searchParams.get('message') ?? '']?.());

  // Handle OAuth
  async function handleGitHubOAuth() {
    try {
      const result = await authClient.signIn.social({
        provider: 'github',
        callbackURL: '/sailor'
      });

      // If we get a successful result, redirect
      if (result?.data && 'user' in result.data) {
        window.location.href = '/sailor';
      } else if (result && 'user' in result) {
        window.location.href = '/sailor';
      }
    } catch (error) {
      console.error('GitHub OAuth error:', error);
      error = m.auth_login_error_github();
    }
  }

  async function handleSubmit(event: Event) {
    event.preventDefault();
    error = '';
    loading = true;

    // Basic client-side validation
    if (!email || !password) {
      error = m.auth_error_fill_all_fields();
      loading = false;
      return;
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      error = m.auth_error_invalid_email();
      loading = false;
      return;
    }

    try {
      const result = await authClient.signIn.email(
        { email, password },
        {
          headers: turnstileToken ? { 'x-captcha-response': turnstileToken } : undefined
        }
      );

      if (result && result.data && 'user' in result.data) {
        // Force a page reload to ensure session is established
        window.location.href = '/sailor';
      } else if (result && 'user' in result) {
        // Force a page reload to ensure session is established
        window.location.href = '/sailor';
      } else {
        error = result?.error?.message || m.auth_login_invalid_credentials();
      }
    } catch (e) {
      error = m.auth_login_error_generic();
      console.error('Login error:', e);
    } finally {
      loading = false;
    }
  }
</script>

<svelte:head>
  <title>{m.auth_login_page_title()} - Sailor CMS</title>
</svelte:head>

<AuthCard
  title={m.auth_login_welcome()}
  subtitle={m.auth_login_subtitle()}
  {notice}
  {error}
  onGitHub={data?.hasGitHubOAuth ? handleGitHubOAuth : undefined}
  link={data.registrationEnabled
    ? { href: '/sailor/auth/signup', label: m.auth_login_no_account() }
    : undefined}
>
  <form method="POST" onsubmit={handleSubmit} class="flex flex-col gap-4">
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
      <div class="flex items-center justify-between">
        <Label for="password">{m.auth_field_password()}</Label>
        <a
          href="/sailor/auth/forgot-password"
          class="text-muted-foreground hover:text-foreground text-xs hover:underline"
        >
          {m.auth_login_forgot_password()}
        </a>
      </div>
      <Input
        id="password"
        name="password"
        type="password"
        placeholder={m.auth_field_password_placeholder()}
        required
        bind:value={password}
      />
    </div>
    <Turnstile bind:token={turnstileToken} />
    <Button type="submit" class="w-full" disabled={loading}>
      {loading ? m.auth_login_signing_in() : m.auth_login_button()}
    </Button>
  </form>
</AuthCard>
