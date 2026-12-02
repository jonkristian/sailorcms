import { fieldConfigurations } from '$sailor/generated/fields';
import type { FieldConfig } from './storage';

export type DefinitionKind = 'collection' | 'global' | 'block';

const GROUP = { collection: 'collections', global: 'globals', block: 'blocks' } as const;

/**
 * A template's generated definition (`generated/fields.ts`): name, options,
 * `localized`, `dataType` and its effective fields, core fields included.
 * `slug` is the definition key.
 */
export function definitionOf(kind: DefinitionKind, slug: string): FieldConfig | undefined {
  return (fieldConfigurations as Record<string, Record<string, FieldConfig>>)[GROUP[kind]]?.[slug];
}

/** A template's effective fields, or `{}` when the slug is unknown. */
export function fieldsOf(kind: DefinitionKind, slug: string): Record<string, FieldConfig> {
  return definitionOf(kind, slug)?.fields ?? {};
}
