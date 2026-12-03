<script lang="ts">
  import { restoreGlobalItem } from '../../../globals/data.remote.js';
  import { purgeGlobalItem } from '../../data.remote.js';
  import RecoverySection from '../../(components)/RecoverySection.svelte';
  import { m } from '$sailor/i18n';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{m.recovery_breadcrumb_title({ label: data.label })} - Sailor CMS</title>
</svelte:head>

<RecoverySection
  title={data.label}
  description={m.recovery_globals_description()}
  pagination={data.pagination}
  labels={data.itemLabels}
  items={data.items}
  canRestore={data.permissions.restore}
  canPurge={data.permissions.purge}
  restore={(itemId) => restoreGlobalItem({ globalSlug: data.slug, itemId })}
  purge={(itemId) => purgeGlobalItem({ globalSlug: data.slug, itemId })}
/>
