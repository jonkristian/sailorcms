// A template's effective fields: the core fields Sailor adds, merged with the
// fields the template declares. This is what `generated/fields.ts` holds and
// what the admin, the save path and the public readers work from.
//
// Loaded by the CLI as plain .ts, so it only imports relative files that
// themselves import nothing at runtime.

import { BLOCK_CORE_FIELDS, CORE_FIELDS, SEO_FIELDS } from '../types';
import type { EntityKind, FieldConfig } from './storage';

type FieldMap = Record<string, FieldConfig>;

interface TemplateLike {
  fields?: FieldMap;
  options?: { seo?: boolean };
  dataType?: string;
}

/** Whether a template gets the SEO fields: a collection or repeatable global with `options.seo`. */
export function hasSeo(kind: EntityKind, template: TemplateLike): boolean {
  if (template.options?.seo !== true) return false;
  return kind === 'collection' || (kind === 'global' && template.dataType === 'repeatable');
}

/**
 * Core fields for an entity, before the template's own fields:
 * - collections and repeatable globals: the core fields, plus SEO fields with `options.seo`
 * - relational globals: the core fields
 * - flat globals: `last_modified_by` only
 * - blocks: the block core fields (title, sort)
 */
function coreFieldsFor(kind: EntityKind, template: TemplateLike): FieldMap {
  if (kind === 'block') return BLOCK_CORE_FIELDS;
  if (kind === 'global' && template.dataType === 'flat') {
    return { last_modified_by: CORE_FIELDS.last_modified_by };
  }
  if (hasSeo(kind, template)) {
    return { ...CORE_FIELDS, ...SEO_FIELDS };
  }
  return CORE_FIELDS;
}

/**
 * Merge a template's fields over the core fields. Redeclaring a core field
 * adjusts it rather than replacing it: `title: { label: 'Question' }` keeps
 * the core field's type and requirements. An `override` block is applied the
 * same way.
 */
export function effectiveFields(kind: EntityKind, template: TemplateLike): FieldMap {
  const core = coreFieldsFor(kind, template);
  const merged: FieldMap = { ...core };
  for (const [key, field] of Object.entries(template.fields ?? {})) {
    if (!(key in core)) {
      merged[key] = field;
      continue;
    }
    const { override, ...rest } = (field ?? {}) as FieldMap;
    merged[key] = { ...core[key], ...(override ?? {}), ...rest };
  }
  return merged;
}
