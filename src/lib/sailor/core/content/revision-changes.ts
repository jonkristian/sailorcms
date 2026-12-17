// What differs between two revision snapshots of an item, field by field and
// block by block, in the terms an editor knows: field labels, block names and
// readable values. The revisions dialog renders the result; the raw snapshot
// diff stays available behind its toggle.

import { fieldLabel, stripHtml } from './display';

type FieldDef = {
  type?: string;
  label?: string;
  title?: string;
  options?: { label: string; value: unknown }[];
};
type BlockDef = { name?: string; fields?: Record<string, FieldDef> };
type Snapshot = Record<string, unknown>;
type StoredBlock = { id?: string; blockType?: string; content?: Snapshot };
type LabelFn = (key: string, field: FieldDef | undefined) => string;

export type ChangeValue =
  | { kind: 'empty' }
  | { kind: 'text'; text: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'list'; items: string[] }
  | { kind: 'files'; count: number }
  | { kind: 'rows'; count: number };

export type RevisionChange =
  | { type: 'field'; label: string; block?: string; from: ChangeValue; to: ChangeValue }
  | { type: 'block-added' | 'block-removed'; block: string; title: string }
  | { type: 'blocks-reordered' };

/** Columns every row carries that say nothing about the content. */
const BOOKKEEPING = new Set([
  'id',
  'created_at',
  'updated_at',
  'deleted_at',
  'deleted_by',
  'author',
  'last_modified_by',
  'sort',
  'parent_id',
  'group_id',
  'blocks',
  'blockGroups'
]);

function isBookkeeping(key: string): boolean {
  return BOOKKEEPING.has(key) || /_(name|email)$/.test(key);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function itemTitle(value: unknown): string {
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    return String(v.title ?? v.name ?? v.label ?? v.id ?? '');
  }
  return String(value ?? '');
}

function toValue(field: FieldDef | undefined, raw: unknown): ChangeValue {
  if (raw == null || raw === '' || (Array.isArray(raw) && raw.length === 0))
    return { kind: 'empty' };
  switch (field?.type) {
    case 'file':
    case 'file_relation':
      return { kind: 'files', count: Array.isArray(raw) ? raw.length : 1 };
    case 'array':
      return { kind: 'rows', count: Array.isArray(raw) ? raw.length : 1 };
    case 'boolean':
      return { kind: 'bool', value: !!raw };
    case 'relation':
    case 'tags':
      return { kind: 'list', items: (Array.isArray(raw) ? raw : [raw]).map(itemTitle) };
    case 'select': {
      const option = field.options?.find((o) => o.value === raw);
      return { kind: 'text', text: option?.label ?? String(raw) };
    }
  }
  if (typeof raw === 'boolean') return { kind: 'bool', value: raw };
  if (typeof raw === 'string' || typeof raw === 'number') {
    return { kind: 'text', text: stripHtml(String(raw)) };
  }
  return { kind: 'text', text: JSON.stringify(raw) };
}

function fieldChanges(
  from: Snapshot,
  to: Snapshot,
  fields: Record<string, FieldDef>,
  block?: string,
  label: LabelFn = fieldLabel
): RevisionChange[] {
  const keys = [...Object.keys(fields)];
  for (const key of [...Object.keys(from), ...Object.keys(to)]) {
    if (!keys.includes(key)) keys.push(key);
  }
  const out: RevisionChange[] = [];
  for (const key of keys) {
    if (isBookkeeping(key) || same(from[key], to[key])) continue;
    const field = fields[key];
    const fromValue = toValue(field, from[key]);
    const toValue_ = toValue(field, to[key]);
    // Two empty forms ('' and null) aren't a change an editor would see
    if (fromValue.kind === 'empty' && toValue_.kind === 'empty') continue;
    out.push({
      type: 'field',
      label: label(key, field),
      block,
      from: fromValue,
      to: toValue_
    });
  }
  return out;
}

function blockTitle(block: StoredBlock): string {
  const content = block.content ?? {};
  const title = content.title ?? content.heading ?? '';
  return typeof title === 'string' ? stripHtml(title) : '';
}

/**
 * The changes that turn snapshot `from` into snapshot `to`: item fields in
 * template order, then blocks matched by id (added, removed, reordered, and
 * field changes inside the ones both have).
 */
export function revisionChanges(
  from: Snapshot,
  to: Snapshot,
  fields: Record<string, FieldDef>,
  blockDefs: Record<string, BlockDef> = {},
  label: LabelFn = fieldLabel
): RevisionChange[] {
  const changes = fieldChanges(from, to, fields, undefined, label);

  const fromBlocks = (Array.isArray(from.blocks) ? from.blocks : []) as StoredBlock[];
  const toBlocks = (Array.isArray(to.blocks) ? to.blocks : []) as StoredBlock[];
  const fromById = new Map(fromBlocks.map((b) => [b.id, b]));
  const toIds = new Set(toBlocks.map((b) => b.id));
  const name = (b: StoredBlock) => blockDefs[b.blockType ?? '']?.name ?? b.blockType ?? '';

  for (const block of fromBlocks) {
    if (!toIds.has(block.id)) {
      changes.push({ type: 'block-removed', block: name(block), title: blockTitle(block) });
    }
  }
  for (const block of toBlocks) {
    const before = fromById.get(block.id);
    if (!before) {
      changes.push({ type: 'block-added', block: name(block), title: blockTitle(block) });
      continue;
    }
    const where = blockTitle(block) ? `${name(block)}: ${blockTitle(block)}` : name(block);
    changes.push(
      ...fieldChanges(
        before.content ?? {},
        block.content ?? {},
        blockDefs[block.blockType ?? '']?.fields ?? {},
        where,
        label
      )
    );
  }

  const kept = (list: StoredBlock[], other: Set<unknown>) =>
    list.filter((b) => other.has(b.id)).map((b) => b.id);
  const fromOrder = kept(fromBlocks, toIds);
  const toOrder = kept(toBlocks, new Set(fromBlocks.map((b) => b.id)));
  if (!same(fromOrder, toOrder)) changes.push({ type: 'blocks-reordered' });

  return changes;
}
