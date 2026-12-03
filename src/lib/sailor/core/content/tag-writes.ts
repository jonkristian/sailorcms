// Tag writes that take their executor, so a save can tag inside its transaction.

import { and, eq } from 'drizzle-orm';
import { generateUUID, slugify } from '../utils/common';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

/** The shared `tags` and `taggables` tables. */
export interface TagTables {
  tags: Loose;
  taggables: Loose;
}

/**
 * A tags-field value as a clean list of names. Accepts what the editor and
 * forms send: strings, `{ name }` or `{ value }` objects, or a mix.
 */
export function toTagNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((t: Loose) =>
      typeof t === 'object' && t !== null
        ? t.name || t.value || undefined
        : typeof t === 'string'
          ? t
          : undefined
    )
    .filter(Boolean) as string[];
}

/** Replace an entity's tags with `names`, creating tags that don't exist yet. */
export async function replaceTags(
  exec: Loose,
  { tags, taggables }: TagTables,
  taggableType: string,
  taggableId: string,
  names: string[]
): Promise<void> {
  await exec
    .delete(taggables)
    .where(and(eq(taggables.taggable_type, taggableType), eq(taggables.taggable_id, taggableId)));

  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  if (unique.length === 0) return;

  const tagIds: string[] = [];
  for (const name of unique) {
    const [found] = await exec
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.name, name))
      .limit(1);
    if (found) {
      tagIds.push(found.id);
      continue;
    }
    const id = generateUUID();
    await exec.insert(tags).values({ id, name, slug: slugify(name) });
    tagIds.push(id);
  }

  await exec.insert(taggables).values(
    tagIds.map((tagId) => ({
      id: generateUUID(),
      tag_id: tagId,
      taggable_type: taggableType,
      taggable_id: taggableId
    }))
  );
}
