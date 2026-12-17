// Base table generator with database adapter integration

export class TableGenerator {
  constructor(adapter, metadataCollector) {
    this.adapter = adapter;
    this.metadata = metadataCollector;
  }

  /**
   * Create a main entity table (collection, global, block).
   *
   * `indexes` is an optional array of `{ type: 'unique' | 'index', name, columns }`
   * emitted as the second arg to the Drizzle table function. Used for composite
   * uniques like `(posts_id, locale)` on localized sibling tables.
   */
  createMainTable(tableName, fields, entityInfo, indexes, opts) {
    const table = this.createTableDefinition(tableName, fields);

    this.metadata.registerTable(tableName, {
      type: 'main',
      entity: entityInfo,
      fields: Object.keys(fields)
    });

    return { name: tableName, table, indexes, opts };
  }

  /**
   * Create an array/child table for storing array field items
   */
  createArrayTable(tableName, parentTable, field, entityInfo, depth = 0) {
    // Determine foreign key field name based on depth
    // depth = 0 means first-level array (directly under main entity table)
    // depth > 0 means nested array (array within array)
    let foreignKeyField;
    if (depth > 0) {
      // Nested array - use parent_id only
      foreignKeyField = 'parent_id';
    } else {
      // First-level array - use type-specific ID (block_id, global_id, collection_id)
      foreignKeyField = `${parentTable.split('_')[0]}_id`;
    }

    const fields = {
      id: this.getPrimaryKeyField(),
      [foreignKeyField]: this.getTextField({ notNull: true }),
      sort: this.getIntegerField({ notNull: true, default: 0 }),
      created_at: this.getTimestampField(),
      updated_at: this.getTimestampField(),
      ...this.buildArrayItemFields(field)
    };

    // Add parent_id only for first-level arrays (to support future hierarchical features)
    if (depth === 0) {
      fields.parent_id = this.getTextField();
    }

    const table = this.createTableDefinition(tableName, fields);

    this.metadata.registerTable(tableName, {
      type: 'array',
      entity: entityInfo,
      parent: {
        table: parentTable,
        field: field.name,
        foreignKey: foreignKeyField
      }
    });

    // Add the parent relation
    this.metadata.addRelation({
      fromTable: tableName,
      toTable: parentTable,
      type: 'many-to-one',
      foreignKey: foreignKeyField,
      references: 'id'
    });

    return { name: tableName, table };
  }

  /**
   * Create a file relation table
   */
  createFileTable(tableName, parentTable, field, entityInfo) {
    const fields = {
      id: this.getPrimaryKeyField(),
      parent_id: this.getTextField({ notNull: true }),
      parent_type: this.getTextField({ notNull: true }),
      file_id: this.getTextField({ notNull: true }),
      sort: this.getIntegerField({ notNull: true, default: 0 }),
      alt_override: this.getTextField(),
      // JSON UsageCrop: this use's own crop; see core/files/file-use.ts
      crop: this.getTextField(),
      created_at: this.getTimestampField()
    };

    const table = this.createTableDefinition(tableName, fields);

    this.metadata.registerTable(tableName, {
      type: 'file_relation',
      entity: entityInfo,
      parent: {
        table: parentTable,
        field: field.name
      }
    });

    // Add relations to parent and files table
    this.metadata.addRelation({
      fromTable: tableName,
      toTable: parentTable,
      type: 'many-to-one',
      foreignKey: 'parent_id',
      references: 'id'
    });

    this.metadata.addRelation({
      fromTable: tableName,
      toTable: 'files',
      type: 'many-to-one',
      foreignKey: 'file_id',
      references: 'id'
    });

    return { name: tableName, table };
  }

  /**
   * Create a junction table for many-to-many relations
   */
  createJunctionTable(tableName, fromTable, toTable, entityInfo) {
    const fields = {
      id: this.getPrimaryKeyField(),
      [`${fromTable.split('_')[0]}_id`]: this.getTextField({ notNull: true }),
      target_id: this.getTextField({ notNull: true }),
      // Two independent orderings over the same edges, because one integer
      // cannot express both. `sort` groups by owner: "this target is Nth in the
      // owner's list" — a byline order, a curated related-posts order. It is
      // what the relation picker writes. `inverse_sort` groups by target: "this
      // owner is Nth among everything pointing at this target" — the order of
      // products within a category. Both default to 0, so untouched data ties
      // and falls back to the target's own `sort` exactly as before.
      sort: this.getIntegerField({ notNull: true, default: 0 }),
      inverse_sort: this.getIntegerField({ notNull: true, default: 0 }),
      created_at: this.getTimestampField(),
      updated_at: this.getTimestampField()
    };

    const table = this.createTableDefinition(tableName, fields);

    this.metadata.registerTable(tableName, {
      type: 'junction',
      entity: entityInfo,
      junction: {
        fromTable,
        toTable,
        fromKey: `${fromTable.split('_')[0]}_id`,
        toKey: 'target_id'
      }
    });

    // Add both relations
    this.metadata.addRelation({
      fromTable: tableName,
      toTable: fromTable,
      type: 'many-to-one',
      foreignKey: `${fromTable.split('_')[0]}_id`,
      references: 'id'
    });

    this.metadata.addRelation({
      fromTable: tableName,
      toTable: toTable,
      type: 'many-to-one',
      foreignKey: 'target_id',
      references: 'id'
    });

    return { name: tableName, table };
  }

  // Database adapter wrapper methods
  createTableDefinition(name, fields) {
    // Return a simple object for now - we'll build the actual Drizzle table later
    return fields;
  }

  getPrimaryKeyField() {
    return 'PRIMARY_KEY';
  }

  getTextField(options = {}) {
    return { type: 'text', ...options };
  }

  getIntegerField(options = {}) {
    return { type: 'integer', ...options };
  }

  getTimestampField() {
    return { type: 'timestamp' };
  }

  getNullableTimestampField() {
    return { type: 'timestamp', nullable: true };
  }

  /**
   * Build fields for array items based on field definition
   */
  buildArrayItemFields(field) {
    const fields = {};

    if (field.items?.properties) {
      for (const [key, fieldDef] of Object.entries(field.items.properties)) {
        // Skip nested arrays and files (they get their own tables)
        if (fieldDef.type === 'array' || fieldDef.type === 'file') continue;

        if (fieldDef.type === 'number') {
          fields[key] = this.getIntegerField();
        } else if (fieldDef.type === 'boolean') {
          fields[key] = this.getIntegerField({ mode: 'boolean' });
        } else {
          fields[key] = this.getTextField();
        }
      }
    }

    return fields;
  }
}
