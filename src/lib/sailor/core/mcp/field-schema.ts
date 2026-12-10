// Template fields as JSON Schema, in the shape `get_item` returns an item and
// the write tools take it: the admin editor's save payload.

import type { FieldDefinition } from '../types';

type JsonSchema = Record<string, unknown>;

/** Fields the server fills in or the admin positions by drag and drop. */
const SYSTEM_FIELDS = new Set(['author', 'sort', 'parent_id', 'last_modified_by']);

function targetOf(field: FieldDefinition): string {
  const r = field.relation;
  if (r?.targetCollection) return `the "${r.targetCollection}" collection`;
  if (r?.targetGlobal) return `the "${r.targetGlobal}" global`;
  return 'the related type';
}

function fileSchema(field: FieldDefinition): JsonSchema {
  const options = (field.items as { multiple?: boolean } | undefined) ?? field.file;
  const id = 'a file id from list_files or upload_file';
  return options?.multiple
    ? { type: 'array', items: { type: 'string' }, description: `File ids: ${id}` }
    : { type: 'string', description: `${id[0].toUpperCase()}${id.slice(1)}, or "" for none` };
}

function typeSchema(field: FieldDefinition): JsonSchema {
  switch (field.type) {
    case 'number':
      return { type: 'number' };
    case 'boolean':
      return { type: 'boolean' };
    case 'date':
      return { type: 'string', description: 'ISO 8601 date' };
    case 'email':
      return { type: 'string', format: 'email' };
    case 'link':
      return { type: 'string', description: 'URL or site path' };
    case 'color':
      return { type: 'string', description: 'Hex color, e.g. #1a2b3c' };
    case 'wysiwyg':
      return { type: 'string', description: 'HTML' };
    case 'select':
      return { type: 'string', enum: (field.options ?? []).map((o) => o.value) };
    case 'tags':
      return { type: 'array', items: { type: 'string' }, description: 'Tag names' };
    case 'file':
      return fileSchema(field);
    case 'relation':
      return field.relation?.type === 'many-to-many'
        ? {
            type: 'array',
            items: { type: 'string' },
            description: `Ids of items in ${targetOf(field)}, in order. get_item shows them as { id, title }; either form is accepted.`
          }
        : {
            type: ['string', 'null'],
            description: `The id of an item in ${targetOf(field)}. get_item shows it as { id, title }; either form is accepted.`
          };
    case 'reverse':
      return {
        type: 'array',
        items: { type: 'string' },
        description: 'Ids of the items that link here',
        ...(field.reverse?.editable === false ? { readOnly: true } : {})
      };
    case 'object':
      return objectSchema(field.properties ?? {});
    case 'array': {
      const items = field.items as FieldDefinition | undefined;
      const row =
        items?.type === 'object' || items?.properties
          ? objectSchema(items.properties ?? {}, { id: { type: 'string' } })
          : items
            ? fieldToJsonSchema(items)
            : {};
      return {
        type: 'array',
        items: row,
        description:
          'The whole list: rows left out are removed. Keep the id of rows you keep.' +
          (field.nestable ? ' Rows may nest under another row through parent_id.' : '')
      };
    }
    default:
      // string, text, textarea
      return field.marks?.length
        ? { type: 'string', description: `Inline HTML (${field.marks.join(', ')})` }
        : { type: 'string' };
  }
}

/** One field's value as JSON Schema, titled and described from its template. */
export function fieldToJsonSchema(field: FieldDefinition): JsonSchema {
  const schema = typeSchema(field);
  const title = field.label ?? field.title;
  const notes = [field.description, schema.description].filter(Boolean).join('. ');
  return {
    ...schema,
    ...(title ? { title } : {}),
    ...(notes ? { description: notes } : {})
  };
}

/** Fields as an object schema, leaving out the ones the server fills in. */
export function objectSchema(
  fields: Record<string, FieldDefinition>,
  extra: Record<string, JsonSchema> = {}
): JsonSchema {
  const properties: Record<string, JsonSchema> = { ...extra };
  const required: string[] = [];
  for (const [name, field] of Object.entries(fields)) {
    if (SYSTEM_FIELDS.has(name)) continue;
    properties[name] = fieldToJsonSchema(field);
    if (field.required) required.push(name);
  }
  return { type: 'object', properties, ...(required.length ? { required } : {}) };
}
