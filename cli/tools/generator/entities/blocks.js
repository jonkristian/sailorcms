// Block table generator - handles reusable content blocks

export class BlockGenerator {
  constructor(tableGenerator, stringUtils) {
    this.tableGen = tableGenerator;
    this.toSnakeCase = stringUtils.toSnakeCase;
    this.storage = stringUtils.storage;
    this.effectiveFields = stringUtils.effectiveFields;
  }

  /**
   * Generate all tables for a block definition
   */
  generateTables(blockSlug, definition, coreFields) {
    const tables = [];
    const entityInfo = {
      type: 'block',
      slug: blockSlug
    };

    // Create main block table
    const mainTable = this.createMainBlockTable(blockSlug, definition, coreFields, entityInfo);
    tables.push(mainTable);

    // Create child tables for arrays and files
    const childTables = this.createChildTables(mainTable.name, definition.fields || {}, entityInfo);
    tables.push(...childTables);

    // Handle relation fields (foreign keys, junction tables)
    const allFields = this.mergeFields(definition, coreFields);
    const relationTables = this.createRelationTables(mainTable.name, allFields, entityInfo);
    tables.push(...relationTables);

    return tables;
  }

  /**
   * Create the main block table
   */
  createMainBlockTable(blockSlug, definition, coreFields, entityInfo) {
    const tableName = this.storage.mainTable('block', blockSlug);

    // Merge core block fields with template fields
    const allFields = this.mergeFields(definition, coreFields);

    // Build table fields, excluding arrays and files
    const tableFields = this.buildMainTableFields(allFields, definition);

    return this.tableGen.createMainTable(tableName, tableFields, entityInfo);
  }

  /**
   * Create child tables for arrays and file fields
   */
  createChildTables(mainTableName, templateFields, entityInfo) {
    const tables = [];

    for (const [fieldName, fieldDef] of Object.entries(templateFields)) {
      if (fieldDef.type === 'array') {
        tables.push(...this.createArrayTables(mainTableName, fieldName, fieldDef, entityInfo));
      } else if (fieldDef.type === 'file') {
        // Always create relation table for file fields (allows changing multiple flag without migration)
        tables.push(this.createFileTable(mainTableName, fieldName, fieldDef, entityInfo));
      }
    }

    return tables;
  }

  /**
   * Create array tables (with potential nesting)
   */
  createArrayTables(parentTable, fieldName, fieldDef, entityInfo, depth = 0) {
    const tables = [];
    const arrayTableName = this.storage.childTable(parentTable, fieldName);

    // Create the main array table, passing depth to determine correct foreign key field
    const arrayTable = this.tableGen.createArrayTable(
      arrayTableName,
      parentTable,
      { name: fieldName, ...fieldDef },
      entityInfo,
      depth
    );
    tables.push(arrayTable);

    // Handle nested arrays and files within this array
    if (fieldDef.items?.properties) {
      for (const [itemFieldName, itemFieldDef] of Object.entries(fieldDef.items.properties)) {
        if (itemFieldDef.type === 'array') {
          tables.push(
            ...this.createArrayTables(
              arrayTableName,
              itemFieldName,
              itemFieldDef,
              entityInfo,
              depth + 1
            )
          );
        } else if (itemFieldDef.type === 'file') {
          tables.push(
            this.createFileTable(arrayTableName, itemFieldName, itemFieldDef, entityInfo)
          );
        } else if (
          itemFieldDef.type === 'relation' &&
          itemFieldDef.relation?.type === 'many-to-many'
        ) {
          console.warn(
            `Warning: many-to-many relation '${itemFieldName}' inside array '${fieldName}' on ${entityInfo.type} '${entityInfo.slug}' is unsupported — no junction table is generated and save/load paths will silently drop values. Model the relation at the parent entity level instead.`
          );
        }
      }
    }

    return tables;
  }

  /**
   * Create a file relation table
   */
  createFileTable(parentTable, fieldName, fieldDef, entityInfo) {
    const fileTableName = this.storage.childTable(parentTable, fieldName);
    return this.tableGen.createFileTable(
      fileTableName,
      parentTable,
      { name: fieldName, ...fieldDef },
      entityInfo
    );
  }

  /**
   * Create junction tables for many-to-many relations
   */
  createRelationTables(mainTableName, allFields, entityInfo) {
    const tables = [];

    for (const [fieldName, fieldDef] of Object.entries(allFields)) {
      if (fieldDef.type !== 'relation') continue;

      const relation = fieldDef.relation;
      if (!relation) continue;

      if (relation.type === 'many-to-many') {
        // Create junction table for many-to-many relations
        const targetTable = this.resolveTargetTable(relation);
        const junctionTableName = this.storage.defaultJunctionTable(
          mainTableName.replace('block_', ''),
          fieldName
        );

        const junctionTable = this.tableGen.createJunctionTable(
          junctionTableName,
          mainTableName,
          targetTable,
          entityInfo
        );
        tables.push(junctionTable);
      } else {
        // one-to-one and one-to-many relations just add foreign key to main table
        // The foreign key is handled in buildMainTableFields
        // But we need to track the relation for proper Drizzle relation generation
        const targetTable = this.resolveTargetTable(relation);

        this.tableGen.metadata.addRelation({
          fromTable: mainTableName,
          toTable: targetTable,
          type: relation.type === 'one-to-one' ? 'many-to-one' : 'one-to-many',
          foreignKey: fieldName,
          references: 'id'
        });
      }
    }

    return tables;
  }

  /**
   * Resolve target table name from relation definition
   */
  resolveTargetTable(relation) {
    if (relation.targetGlobal) {
      const targetTable = `global_${relation.targetGlobal}`;
      // Validate that the target table exists in metadata
      if (!this.tableGen.metadata.getTableMetadata(targetTable)) {
        console.warn(
          `Warning: Relation target table '${targetTable}' not found in metadata. Available global tables:`,
          this.tableGen.metadata.getTablesByType('global').map((t) => t.name)
        );
      }
      return targetTable;
    }
    if (relation.targetCollection) {
      const targetTable = `collection_${relation.targetCollection}`;
      // Validate that the target table exists in metadata
      if (!this.tableGen.metadata.getTableMetadata(targetTable)) {
        console.warn(
          `Warning: Relation target table '${targetTable}' not found in metadata. Available collection tables:`,
          this.tableGen.metadata.getTablesByType('collection').map((t) => t.name)
        );
      }
      return targetTable;
    }
    throw new Error(`Invalid relation: ${JSON.stringify(relation)}`);
  }

  /**
   * The block's effective fields (`effectiveFields`, as `fields.ts` holds
   * them): a redeclared core field is adjusted rather than replaced.
   */
  mergeFields(definition) {
    return this.effectiveFields('block', definition);
  }

  /**
   * Build main table fields, excluding arrays and files
   */
  buildMainTableFields(allFields, definition) {
    const fields = {
      id: this.tableGen.getPrimaryKeyField(),
      collection_id: this.tableGen.getTextField({ notNull: true }),
      // Nullable link to a block_groups row. null = root-level block; otherwise
      // the containing group. Read relative to its container together with sort.
      group_id: this.tableGen.getTextField(),
      sort: this.tableGen.getIntegerField({ notNull: true, default: 0 }),
      created_at: this.tableGen.getTimestampField(),
      updated_at: this.tableGen.getTimestampField(),
      deleted_at: this.tableGen.getNullableTimestampField(),
      deleted_by: this.tableGen.getTextField()
    };

    // Add all merged core+template fields (skip arrays and many-to-many relations - they get separate tables)
    for (const [fieldName, fieldDef] of Object.entries(allFields)) {
      if (fieldDef.type === 'array') {
        // Arrays get separate tables
        continue;
      }

      // `reverse` is a read of another entity's relation — no column, no table.
      if (fieldDef.type === 'reverse') continue;

      if (fieldDef.type === 'relation') {
        // Handle relation fields that need foreign keys in main table
        const relation = fieldDef.relation;
        if (relation && relation.type !== 'many-to-many') {
          // one-to-one and one-to-many relations add foreign key to main table
          fields[fieldName] = this.tableGen.getTextField();
        }
        continue;
      }

      if (fieldDef.type === 'file') {
        // All file fields use relation tables (no columns on main table)
        continue;
      }

      if (fieldDef.type === 'tags') {
        // Tags are stored via the polymorphic `taggables` join table, not as
        // a column on the entity. Skip so we don't create a phantom column.
        continue;
      }

      // `reverse` is a read of another entity's relation — no column, no table.
      if (fieldDef.type === 'reverse') continue;

      fields[fieldName] = this.buildFieldDefinition(fieldName, fieldDef);
    }

    return fields;
  }

  /**
   * Build a single field definition with proper constraints
   */
  buildFieldDefinition(fieldName, fieldDef) {
    const options = {
      notNull: fieldDef.required,
      default: fieldDef.default
    };

    if (fieldDef.type === 'number') {
      return this.tableGen.getIntegerField(options);
    }

    if (fieldDef.type === 'boolean') {
      return this.tableGen.getIntegerField({ ...options, mode: 'boolean' });
    }

    // Default to text field
    return this.tableGen.getTextField(options);
  }
}
