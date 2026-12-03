// The app's row resolver: the generated schema and definitions, with the
// project's content settings.

import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { getContentSettings } from '../settings/i18n';
import { createRowResolver } from './rows';

export const {
  resolveItem,
  translationsOf,
  contentOf,
  labelsOf,
  listSource,
  hydrate,
  deletedFilter,
  statusFilter
} = createRowResolver({
  db,
  schema: schema as never,
  definitions: fieldConfigurations as never,
  settings: () => {
    const { defaultLocale, fallback } = getContentSettings();
    return { defaultLocale, fallback };
  }
});
