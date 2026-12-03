<script lang="ts">
  import { page } from '$app/state';
  import { resolve } from '$app/paths';

  const missing = $derived(page.status === 404);
</script>

<svelte:head>
  <title>{missing ? 'Not found' : 'Something went wrong'}</title>
</svelte:head>

<div class="wrap">
  <header class="page-head">
    <p class="meta">Error {page.status}</p>
    <h1>{missing ? 'This page isn’t here' : 'This page couldn’t load'}</h1>
    <p class="standfirst">
      {missing
        ? 'The address may be mistyped, or the page was moved or unpublished.'
        : 'The server ran into a problem. Try again in a moment.'}
    </p>
    <div>
      <a class="button primary" href={resolve('/(site)')}>Go to the front page</a>
    </div>
  </header>
</div>
