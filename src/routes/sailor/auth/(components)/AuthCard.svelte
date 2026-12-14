<script lang="ts">
  import { Card, CardContent } from 'sailorcms/components/ui/card/index.js';
  import { Alert, AlertDescription } from 'sailorcms/components/ui/alert/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import SailLogo from 'sailorcms/components/sailor/harbour/SailLogo.svelte';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import { m } from '$sailor/i18n';
  import type { Snippet } from 'svelte';

  /**
   * The frame of every sign-in page: the logo, a title, notices above the
   * card, an optional GitHub button, the page's form, and a link below.
   */
  let {
    title,
    subtitle,
    notice,
    error,
    onGitHub,
    link,
    children
  }: {
    title: string;
    subtitle: string;
    /** Something that went right, e.g. "account created". */
    notice?: string;
    error?: string;
    /** Offers GitHub above the form, with an "or" between. */
    onGitHub?: () => void;
    /** Under the card, e.g. back to sign in. */
    link?: { href: string; label: string };
    children: Snippet;
  } = $props();
</script>

<div class="flex w-full max-w-sm flex-col gap-4">
  {#if notice}
    <Alert>
      <CircleCheck />
      <AlertDescription>{notice}</AlertDescription>
    </Alert>
  {/if}
  {#if error}
    <Alert variant="destructive">
      <CircleAlert />
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  {/if}

  <Card>
    <CardContent class="flex flex-col gap-6">
      <div class="flex flex-col items-center gap-4 text-center">
        <SailLogo tile class="size-14" />
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-bold tracking-tight">{title}</h1>
          <p class="text-muted-foreground text-hint">{subtitle}</p>
        </div>
      </div>

      {#if onGitHub}
        <div class="flex flex-col gap-4">
          <Button type="button" variant="outline" class="w-full" onclick={onGitHub}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"
              />
            </svg>
            {m.auth_oauth_github()}
          </Button>
          <div
            class="text-muted-foreground flex items-center gap-3 text-xs font-medium tracking-wide uppercase"
          >
            <hr class="flex-1" />
            {m.auth_oauth_divider()}
            <hr class="flex-1" />
          </div>
        </div>
      {/if}

      {@render children()}
    </CardContent>
  </Card>

  {#if link}
    <a href={link.href} class="text-muted-foreground text-hint self-center hover:underline">
      {link.label}
    </a>
  {/if}
</div>
