// What differs between two revision snapshots of an item, field by field and
// block by block, in the terms an editor knows: field labels, block names and
// readable values. The revisions dialog renders the result; the raw snapshot
// diff stays available behind its toggle.

import { fieldLabel, stripHtml } from './display';
import { audiencesOf } from './audiences';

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
/** `content.audiences`: the name of block audiences, and their sides. */
type Sides = { label: string | null; options: { value: string; label: string }[] };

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

/** Row timestamps change on every save, since saving rewrites array rows. */
const STAMPS = new Set(['created_at', 'updated_at', 'deleted_at', 'deleted_by']);

function withoutStamps(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutStamps);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !STAMPS.has(key))
      .map(([key, v]) => [key, withoutStamps(v)])
  );
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(withoutStamps(a ?? null)) === JSON.stringify(withoutStamps(b ?? null));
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
  label: LabelFn = fieldLabel,
  sides: Sides | null = null
): RevisionChange[] {
  const keys = [...Object.keys(fields)];
  for (const key of [...Object.keys(from), ...Object.keys(to)]) {
    if (!keys.includes(key)) keys.push(key);
  }
  const out: RevisionChange[] = [];
  for (const key of keys) {
    if (isBookkeeping(key) || same(from[key], to[key])) continue;
    const field = fields[key];
    const isSides = key === 'audiences' && block !== undefined;
    // A key one snapshot lacks and the template no longer has: a field added or removed
    // in the template, not an edit
    const known = !!field || (isSides && !!sides);
    if (!known && (!(key in from) || !(key in to))) continue;
    const read = (raw: unknown) => (isSides ? sideNames(raw, sides) : toValue(field, raw));
    const fromValue = read(from[key]);
    const toValue_ = read(to[key]);
    // Two empty forms ('' and null) aren't a change an editor would see
    if (fromValue.kind === 'empty' && toValue_.kind === 'empty') continue;
    out.push({
      type: 'field',
      // Named as in the block settings: the site's own name, else Sailor's (translated)
      label: isSides ? (sides?.label ?? label(key, { title: 'Shown to' })) : label(key, field),
      block,
      from: fromValue,
      to: toValue_
    });
  }
  return out;
}

/** A block's audiences by the sides' names; none is everyone, shown as empty. */
function sideNames(raw: unknown, sides: Sides | null): ChangeValue {
  const values = audiencesOf(raw);
  if (values.length === 0) return { kind: 'empty' };
  return {
    kind: 'list',
    items: values.map((v) => sides?.options.find((side) => side.value === v)?.label ?? v)
  };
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
  label: LabelFn = fieldLabel,
  sides: Sides | null = null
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
        label,
        sides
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
