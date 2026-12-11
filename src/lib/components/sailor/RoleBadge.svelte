<script lang="ts">
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import { getRoleColor } from 'sailorcms/core/utils/user';
  import { m } from '$sailor/i18n';

  /** A user's role as stored (custom roles have no translation), in the role's colour. */
  let { role }: { role?: string | null } = $props();
</script>

<Badge variant="secondary" class={['self-start', getRoleColor(role || '')]}>
  {role || m.users_summary_role_not_set()}
</Badge>
