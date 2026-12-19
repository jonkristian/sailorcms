<script lang="ts">
  import Card from 'sailorcms/components/sailor/Card.svelte';
  import Page from 'sailorcms/components/sailor/Page.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Book from '@lucide/svelte/icons/book';
  import Github from 'sailorcms/components/sailor/icons/GithubIcon.svelte';
  import Rocket from '@lucide/svelte/icons/rocket';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import { m } from '$sailor/i18n';
  import { MediaQuery } from 'svelte/reactivity';
  import { sailorVersion, changelogUrl } from 'sailorcms/core/ui/version';

  const baseDocsUrl = 'https://sailorcms.io/docs';

  // On the right with the header's actions; on phones, where those fold into a menu, the
  // line under the description (the header's own phone breakpoint)
  const phone = new MediaQuery('max-width: 767px', false);
</script>

<svelte:head>
  <title>{m.help_page_title()} - Sailor CMS</title>
</svelte:head>

{#snippet version()}
  <p class="text-muted-foreground text-hint flex items-center gap-2 whitespace-nowrap">
    <span>{m.help_version({ version: sailorVersion })}</span><span aria-hidden="true">·</span>
    <a
      href={changelogUrl}
      target="_blank"
      rel="noopener noreferrer"
      class="hover:text-foreground underline underline-offset-4"
    >
      {m.help_changelog()}
    </a>
  </p>
{/snippet}

<Page narrow>
  {#snippet header()}
    <Header
      title={m.help_page_title()}
      description={m.help_page_description()}
      actions={sailorVersion && !phone.current ? version : undefined}
      meta={sailorVersion && phone.current ? version : undefined}
    />
  {/snippet}

  <SettingsSection title={m.help_quickstart_title()} description={m.help_quickstart_description()}>
    <Card class="flex flex-col gap-4 p-4">
      <div class="grid gap-4 md:grid-cols-2">
        <div class="flex flex-col gap-1">
          <h3 class="text-sm font-semibold">{m.help_step1_title()}</h3>
          <p class="text-muted-foreground text-hint">{m.help_step1_text()}</p>
        </div>
        <div class="flex flex-col gap-1">
          <h3 class="text-sm font-semibold">{m.help_step2_title()}</h3>
          <p class="text-muted-foreground text-hint">{m.help_step2_text()}</p>
        </div>
        <div class="flex flex-col gap-1">
          <h3 class="text-sm font-semibold">{m.help_step3_title()}</h3>
          <p class="text-muted-foreground text-hint">{m.help_step3_text()}</p>
        </div>
        <div class="flex flex-col gap-1">
          <h3 class="text-sm font-semibold">{m.help_step4_title()}</h3>
          <p class="text-muted-foreground text-hint">{m.help_step4_text()}</p>
        </div>
      </div>
      <Button
        href="{baseDocsUrl}/getting-started"
        target="_blank"
        rel="noopener noreferrer"
        class="self-start"
      >
        <Rocket />{m.help_get_started()}<ExternalLink />
      </Button>
    </Card>
  </SettingsSection>

  <SettingsSection title={m.help_docs_title()} description={m.help_docs_description()}>
    <div class="flex flex-wrap gap-3">
      <Button variant="outline" href={baseDocsUrl} target="_blank" rel="noopener noreferrer">
        <Book />{m.help_docs_browse()}<ExternalLink />
      </Button>
      <Button
        variant="outline"
        href="{baseDocsUrl}/contributing"
        target="_blank"
        rel="noopener noreferrer"
      >
        <Github />{m.help_contributing()}<ExternalLink />
      </Button>
    </div>
  </SettingsSection>
</Page>
