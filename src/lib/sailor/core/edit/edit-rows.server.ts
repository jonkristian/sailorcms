// The app's row editing: the generated schema and definitions.

import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { createRowEdit } from './edit-rows';

export const { rowFields, rowEdit } = createRowEdit({
  db,
  schema: schema as never,
  definitions: fieldConfigurations as never
});
