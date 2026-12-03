<script lang="ts">
  import { restoreCollectionItem } from '../../../collections/data.remote.js';
  import { purgeCollectionItem } from '../../data.remote.js';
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
  description={m.recovery_collections_description()}
  pagination={data.pagination}
  labels={data.itemLabels}
  items={data.items}
  canRestore={data.permissions.restore}
  canPurge={data.permissions.purge}
  restore={(itemId) => restoreCollectionItem({ collectionSlug: data.slug, itemId })}
  purge={(itemId) => purgeCollectionItem({ collectionSlug: data.slug, itemId })}
/>
