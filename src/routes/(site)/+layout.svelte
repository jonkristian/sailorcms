<script lang="ts">
  import '../../app.css';
  import AuthWidget from 'sailorcms/components/sailor/AuthWidget.svelte';
  import SailLogo from 'sailorcms/components/sailor/harbour/SailLogo.svelte';
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { edit } from 'sailorcms/utils/edit';

  let { children, data } = $props();

  const siteName = $derived(data.siteSettings?.siteName || 'Sailor');
  const nav = [
    { href: resolve('/(site)/blog'), label: 'Blog' },
    { href: resolve('/(site)/pages'), label: 'Pages' },
    { href: resolve('/(site)/search'), label: 'Search' }
  ];
  const current = (href: string) => page.url.pathname.startsWith(href);
</script>

<div class="site">
  <header class="site-header">
    <div class="wrap bar">
      <a href={resolve('/(site)')} class="brand">
        <SailLogo class="brand-mark" title="" />
        <span>{siteName}</span>
      </a>
      <nav aria-label="Main">
        {#each nav as item (item.href)}
          <a href={item.href} aria-current={current(item.href) ? 'page' : undefined}>{item.label}</a
          >
        {/each}
      </nav>
    </div>
  </header>

  <main class="site-main">
    {@render children()}
  </main>

  <footer class="site-footer">
    <div class="wrap footer-grid" {...edit(data.details)}>
      <div class="footer-about">
        <p class="footer-name">{siteName}</p>
        {#if data.details?.address}
          <!-- The address is rich text from Site Details -->
          <div class="footer-address" {...edit(data.details, 'address')}>
            {@html data.details?.address}
          </div>
        {/if}
      </div>
      {#if data.details?.email || data.details?.socialMedia?.length}
        <ul class="footer-links">
          {#if data.details?.email}
            <li><a href="mailto:{data.details?.email}">{data.details?.email}</a></li>
          {/if}
          {#each data.details?.socialMedia ?? [] as link (link.url)}
            <li><a href={link.url} rel="noopener noreferrer" target="_blank">{link.title}</a></li>
          {/each}
        </ul>
      {/if}
      <p class="footer-small">
        {data.details?.footerText || `© ${new Date().getFullYear()} ${siteName}`}
        <span>Runs on <a href="https://github.com/jonkristian/sailorcms">Sailor</a></span>
      </p>
    </div>
  </footer>
</div>

<AuthWidget />

<style>
  .site {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .site-main {
    flex: 1;
  }

  .site-header {
    position: sticky;
    top: 0;
    z-index: 50;
    background: color-mix(in oklab, var(--mist) 88%, transparent);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--line);
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.5rem;
    min-height: 4rem;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    color: var(--ink);
    text-decoration: none;
    font-weight: 700;
    letter-spacing: -0.01em;
  }

  .brand :global(.brand-mark) {
    width: 1.75rem;
    height: 1.75rem;
    color: var(--accent);
  }

  nav {
    display: flex;
    gap: clamp(1rem, 3vw, 2rem);
  }

  nav a {
    color: var(--muted);
    text-decoration: none;
    font-weight: 500;
    padding-block: 0.25rem;
    border-bottom: 2px solid transparent;
  }

  nav a:hover {
    color: var(--ink);
  }

  nav a[aria-current='page'] {
    color: var(--ink);
    border-bottom-color: var(--accent);
  }

  .site-footer {
    margin-top: clamp(4rem, 10vw, 7rem);
    padding-block: 3rem;
    border-top: 1px solid var(--line);
    background: var(--surface);
    font-size: 0.9375rem;
  }

  .footer-grid {
    display: grid;
    gap: 2rem;
  }

  @media (min-width: 48rem) {
    .footer-grid {
      grid-template-columns: 2fr 1fr;
    }
    .footer-small {
      grid-column: 1 / -1;
    }
  }

  .footer-about {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .footer-name {
    font-weight: 700;
  }

  .footer-address {
    color: var(--muted);
  }

  .footer-links {
    list-style: none;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 0.35rem 1.25rem;
  }

  .footer-small {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem;
    padding-top: 1.5rem;
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: var(--step--1);
  }
</style>
