<script lang="ts">
  import { restoreFile } from 'sailorcms/remote/files.remote.js';
  import { purgeFile } from '../data.remote.js';
  import RecoverySection from '../(components)/RecoverySection.svelte';
  import { m } from '$sailor/i18n';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{m.recovery_breadcrumb_title({ label: m.recovery_files_title() })} - Sailor CMS</title>
</svelte:head>

<RecoverySection
  title={m.recovery_files_title()}
  description={m.recovery_files_description()}
  pagination={data.pagination}
  titleColumnLabel={m.recovery_files_column_name()}
  labels={{ singular: m.common_file_singular(), plural: m.common_file_plural() }}
  showPreview
  items={data.files}
  canRestore={data.permissions.restoreFiles}
  canPurge={data.permissions.purgeFiles}
  restore={(fileId) => restoreFile({ fileId })}
  purge={(fileId) => purgeFile({ fileId })}
/>
