// A collection item as the admin editor holds it, and the save payload it
// sends. The admin page builds its form from these, and on-page editing uses
// the same shapes to record a revision of the whole item, so a revision looks
// the same whichever way the change was made.

import {
  buildGroupsFromPage,
  groupsToPayload,
  groupsWithBlocks,
  type EditorGroup
} from './block-groups';

// Loader rows and template definitions are shaped by each template at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

/** The item's own fields as the form edits them. */
export function buildFormData(page: Loose): Record<string, Loose> {
  return {
    ...(page || {}),
    title: page?.title || '',
    slug: page?.slug || '',
    status: page?.status || 'draft',
    meta_title: page?.meta_title || '',
    meta_description: page?.meta_description || ''
  };
}

/**
 * Reshape the loader's blocks (`data` / `relations` / `fileRelations` split
 * out) into the editor's `{ id, blockType, content, sort, blockSchema }`.
 */
export function buildBlocksFromPage(page: Loose): Loose[] {
  return (page?.blocks || []).map((block: Loose) => {
    const blockData = block.data;
    const blockSchema = block.blockSchema;
    const content: Record<string, Loose> = {};

    Object.keys(blockData).forEach((key) => {
      if (!['id', 'collection_id', 'group_id', 'created_at', 'updated_at', 'sort'].includes(key)) {
        content[key] = blockData[key];
      }
    });

    if (block.relations && block.relations.length > 0) {
      const arrayField = Object.entries(blockSchema.fields).find(
        ([, field]) => (field as Loose).type === 'array'
      );
      if (arrayField) {
        const [fieldName, fieldDef] = arrayField;
        const typedFieldDef = fieldDef as Loose;
        content[fieldName] = block.relations.map((item: Loose) => {
          const processedItem = { ...item };
          if (typedFieldDef.items?.properties) {
            Object.entries(typedFieldDef.items.properties).forEach(
              ([itemFieldName, itemFieldDef]) => {
                const t = itemFieldDef as Loose;
                if (t.type === 'file' && processedItem[itemFieldName]) {
                  if (
                    typeof processedItem[itemFieldName] === 'object' &&
                    processedItem[itemFieldName].id
                  ) {
                    processedItem[itemFieldName] = processedItem[itemFieldName].id;
                  }
                }
              }
            );
          }
          return processedItem;
        });
      }
    }

    if (block.fileRelations) {
      Object.entries(block.fileRelations).forEach(([fieldName, fileIds]) => {
        content[fieldName] = fileIds as string[];
      });
    }

    return {
      id: block.id,
      blockType: block.blockType,
      content,
      group_id: blockData.group_id ?? null,
      sort: blockData.sort,
      blockSchema
    };
  });
}

/** What the editor sends to save: the fields, the blocks and the block groups that hold any. */
export function collectionPayload(
  formData: Record<string, Loose>,
  blocks: Loose[],
  groups: EditorGroup[]
): Record<string, Loose> {
  return {
    ...formData,
    blocks: blocks.map((block: Loose) => ({
      id: block.id,
      blockType: block.blockType,
      group_id: block.group_id ?? null,
      sort: block.sort,
      content: block.content
    })),
    blockGroups: groupsToPayload(groupsWithBlocks(groups, blocks))
  };
}

/** The save payload for an item as stored: what a revision of it holds. */
export function collectionSnapshot(page: Loose): Record<string, Loose> {
  return collectionPayload(
    buildFormData(page),
    buildBlocksFromPage(page),
    buildGroupsFromPage(page)
  );
}
