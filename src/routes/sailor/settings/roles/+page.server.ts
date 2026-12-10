import { roleSettings } from 'sailorcms/core/security.server';
import { m } from '$sailor/i18n';

export const load = async ({ parent }) => {
  // Get shared settings data from layout
  const { settingsData } = await parent();

  // Create header actions for payload preview
  const headerActions = [];
  headerActions.push({
    type: 'payload-preview',
    props: {
      type: 'settings',
      id: 'settings',
      title: m.payload_title_roles(),
      expandedCategory: 'roles',
      initialPayload: settingsData
    }
  });

  return {
    roleSettings,
    headerActions
  };
};
