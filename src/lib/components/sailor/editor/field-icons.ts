import type { Component } from 'svelte';
import Type from '@lucide/svelte/icons/type';
import Text from '@lucide/svelte/icons/text';
import Link from '@lucide/svelte/icons/link';
import AtSign from '@lucide/svelte/icons/at-sign';
import Hash from '@lucide/svelte/icons/hash';
import Calendar from '@lucide/svelte/icons/calendar';
import ToggleLeft from '@lucide/svelte/icons/toggle-left';
import CircleDashed from '@lucide/svelte/icons/circle-dashed';
import Palette from '@lucide/svelte/icons/palette';
import Tags from '@lucide/svelte/icons/tags';
import Link2 from '@lucide/svelte/icons/link-2';
import ImageIcon from '@lucide/svelte/icons/image';
import List from '@lucide/svelte/icons/list';
import Globe from '@lucide/svelte/icons/globe';

const BY_TYPE: Record<string, Component> = {
  string: Type,
  text: Text,
  textarea: Text,
  wysiwyg: Text,
  link: Link,
  email: AtSign,
  number: Hash,
  date: Calendar,
  boolean: ToggleLeft,
  select: CircleDashed,
  color: Palette,
  tags: Tags,
  relation: Link2,
  reverse: Link2,
  file: ImageIcon,
  array: List,
  locale: Globe
};

/** An icon for a field, by its type; the slug field gets the link icon. */
export function fieldIcon(key: string, field: { type?: string }): Component {
  if (key === 'slug') return Link;
  return BY_TYPE[field.type ?? ''] ?? Type;
}

// Fields that need the full width: long text, media and lists keep their own label above
const WIDE = new Set(['textarea', 'wysiwyg', 'file', 'array', 'reverse']);

/** Whether a field gets a full-width row instead of a label and value side by side. */
export function isWideField(field: { type?: string; relation?: { type?: string } }): boolean {
  return (
    WIDE.has(field.type ?? '') ||
    (field.type === 'relation' && field.relation?.type === 'many-to-many')
  );
}

/** Whether a value counts as filled in, for flagging empty required fields. */
export function isFilled(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  return true;
}
