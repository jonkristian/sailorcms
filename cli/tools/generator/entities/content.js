// Table generator for collections and globals. The two share their shape;
// what differs by kind is which core fields they get and which columns stay on
// a localized main table, both of which the storage module and `mergeFields`
// answer.

export class ContentEntityGenerator {
  /**
   * @param {'collection' | 'global'} kind
   */
  constructor(kind, tableGenerator, stringUtils, opts = {}) {
    this.kind = kind;
    this.tableGen = tableGenerator;
    this.toSnakeCase = stringUtils.toSnakeCase;
    this.storage = stringUtils.storage;
    // Slugs currently in the transitional (mid-flip) state: emit relaxed full
    // main + _locales for these. Others get steady-state (identity-only main).
    this.transitionalLocalized = opts.transitionalLocalized ?? new Set();
  }

  /**
   * Generate all tables for a definition.
   */
  generateTables(slug, definition, coreFields) {
    const entityInfo = { type: this.kind, slug };

    // A transitional slug keeps the localized shape for one cycle in either
    // direction, so the migrator can copy between main and `_locales`
    const localized = definition.localized || this.transitionalLocalized.has(slug);
    const tables = [];

    // Main table emission for a localized entity:
    //   - Transitional (mid-flip, set by `db:update` for one cycle): the
    //     relaxed full shape, so the data-copy migrator has main columns to
    //     read from. SQLite refuses `ALTER TABLE ADD COLUMN NOT NULL` on
    //     populated rows; relaxing the constraints lets the flip apply.
    //   - Steady-state: identity-only main; `_locales` is the sole content
    //     store and drizzle records the column drops as ordinary migrations.
    const mainTable = !localized
      ? this.createMainTable(slug, definition, coreFields, entityInfo)
      : this.transitionalLocalized.has(slug)
        ? this.createMainTable(slug, definition, coreFields, entityInfo, { relaxed: true })
        : this.createIdentityOnlyMainTable(slug, entityInfo);
    tables.push(mainTable);

    if (localized) {
      tables.push(
        this.createLocalesTable(slug, definition, coreFields, entityInfo, mainTable.name)
      );
    }

    // Child tables keep the same names either way, so flipping `localized`
    // doesn't rename them; for a localized entity their owner columns hold
    // `_locales` row ids at runtime.
    for (const [fieldName, fieldDef] of Object.entries(definition.fields || {})) {
      if (fieldDef.type === 'array') {
        tables.push(...this.createArrayTables(mainTable.name, fieldName, fieldDef, entityInfo));
      } else if (fieldDef.type === 'file') {
        // Always a relation table, so the `multiple` flag can change without a migration
        tables.push(this.createFileTable(mainTable.name, fieldName, fieldDef, entityInfo));
      }
    }
    for (const [fieldName, fieldDef] of this.seoFileFields(definition, coreFields)) {
      tables.push(this.createFileTable(mainTable.name, fieldName, fieldDef, entityInfo));
    }

    const allFields = this.mergeFields(definition, coreFields);
    tables.push(...this.createRelationTables(slug, mainTable.name, allFields, entityInfo));

    return tables;
  }

  /**
   * Core fields merged with the template's, the template's replacing core
   * ones it redeclares:
   * - collections: the core fields, plus SEO fields with `options.seo`
   * - flat globals: `last_modified_by` only
   * - other globals: the core fields
   */
  mergeFields(definition, coreFields) {
    const { CORE_FIELDS, SEO_FIELDS } = coreFields;
    if (this.kind === 'global' && definition.dataType === 'flat') {
      return { last_modified_by: CORE_FIELDS.last_modified_by, ...definition.fields };
    }
    const seo = this.kind === 'collection' && definition.options?.seo ? SEO_FIELDS : {};
    return { ...CORE_FIELDS, ...seo, ...(definition.fields || {}) };
  }

  /**
   * SEO file fields (og_image) a collection with `options.seo` stores in its
   * own file table, unless the template declares the field itself.
   */
  seoFileFields(definition, coreFields) {
    if (this.kind !== 'collection' || !definition.options?.seo) return [];
    const templateFields = definition.fields || {};
    return Object.entries(coreFields.SEO_FIELDS || {}).filter(
      ([fieldName, fieldDef]) => fieldDef.type === 'file' && !(fieldName in templateFields)
    );
  }

  /**
   * The main table with every column.
   *
   * `opts.relaxed = true` drops NOT NULL / UNIQUE on content columns — used
   * for the localized main table, where those constraints would block
   * `ALTER TABLE ADD COLUMN` on populated rows during the localized flip.
   */
  createMainTable(slug, definition, coreFields, entityInfo, opts = {}) {
    const tableName = this.storage.mainTable(this.kind, slug);
    const allFields = this.mergeFields(definition, coreFields);
    const fields = {
      id: this.tableGen.getPrimaryKeyField(),
      created_at: this.tableGen.getTimestampField(),
      // updated_at lives canonically on `_locales` when localized. Nullable on
      // a relaxed main so the flip's ALTER TABLE ADD COLUMN doesn't trip
      // SQLite's NOT NULL guard.
      updated_at: opts.relaxed
        ? this.tableGen.getNullableTimestampField()
        : this.tableGen.getTimestampField(),
      deleted_at: this.tableGen.getNullableTimestampField(),
      deleted_by: this.tableGen.getTextField()
    };
    Object.assign(fields, this.contentColumns(allFields, [tableName], opts));
    return this.tableGen.createMainTable(tableName, fields, entityInfo, undefined, opts);
  }

  /**
   * The main table of a localized entity in steady state: its identity
   * columns (`mainOnlyColumns`: id, audit columns, and `author` for
   * collections). Everything editable lives on `_locales`.
   */
  createIdentityOnlyMainTable(slug, entityInfo) {
    const tableName = this.storage.mainTable(this.kind, slug);
    const column = {
      id: () => this.tableGen.getPrimaryKeyField(),
      created_at: () => this.tableGen.getTimestampField(),
      deleted_at: () => this.tableGen.getNullableTimestampField()
    };
    const fields = {};
    for (const name of this.storage.mainOnlyColumns(this.kind)) {
      fields[name] = column[name]?.() ?? this.tableGen.getTextField();
    }
    return this.tableGen.createMainTable(tableName, fields, entityInfo);
  }

  /**
   * Locale sibling table: per-locale editable content. Holds the FK back to
   * main, the locale code, and every editable column. Arrays, files, junctions
   * and blocks live in their own tables, keyed on this row's id at runtime.
   * A flat global gets the same shape; one row per locale for its singleton.
   */
  createLocalesTable(slug, definition, coreFields, entityInfo, mainTableName) {
    const tableName = this.storage.localesTable(this.kind, slug);
    const fkField = this.storage.localesForeignKey(slug);

    const fields = {
      id: this.tableGen.getPrimaryKeyField(),
      [fkField]: this.tableGen.getTextField({
        notNull: true,
        references: { table: mainTableName, field: 'id' }
      }),
      locale: this.tableGen.getTextField({ notNull: true }),
      updated_at: this.tableGen.getTimestampField(),
      last_modified_by: this.tableGen.getTextField()
    };

    // Identity stays on main; updated_at / last_modified_by are added above
    const mainOnly = this.storage.mainOnlyColumns(this.kind);
    const contentFields = Object.fromEntries(
      Object.entries(this.mergeFields(definition, coreFields)).filter(
        ([name]) => !mainOnly.has(name) && name !== 'updated_at' && name !== 'last_modified_by'
      )
    );
    Object.assign(fields, this.contentColumns(contentFields, [mainTableName, tableName]));

    // One row per item per locale; a slug unique within a locale
    const indexes = [
      { type: 'unique', name: `${tableName}_item_locale_unique_idx`, columns: [fkField, 'locale'] }
    ];
    if (fields.slug) {
      indexes.push({
        type: 'unique',
        name: `${tableName}_slug_locale_unique_idx`,
        columns: ['slug', 'locale']
      });
    }

    const table = this.tableGen.createMainTable(tableName, fields, entityInfo, indexes);

    // Register the FK relationship so Drizzle's `relations()` knows about it.
    this.tableGen.metadata.addRelation({
      fromTable: tableName,
      toTable: mainTableName,
      type: 'many-to-one',
      foreignKey: fkField,
      references: 'id'
    });

    return table;
  }

  /**
   * Columns for the fields stored on a row. Arrays and files get their own
   * tables, tags the shared taggables table, reverse fields nothing, and
   * many-to-many relations a junction. A single relation is a foreign key,
   * without the constraint when it points back at one of `ownTables` (a
   * self-reference would be a circular dependency at schema emit).
   */
  contentColumns(allFields, ownTables, opts = {}) {
    const fields = {};
    for (const [fieldName, fieldDef] of Object.entries(allFields)) {
      if (['array', 'file', 'tags', 'reverse'].includes(fieldDef.type)) continue;

      if (fieldDef.type === 'relation') {
        const relation = fieldDef.relation;
        if (relation && relation.type !== 'many-to-many') {
          const targetTable = this.resolveTargetTable(relation);
          fields[fieldName] = ownTables.includes(targetTable)
            ? this.tableGen.getTextField()
            : this.tableGen.getTextField({ references: { table: targetTable, field: 'id' } });
        }
        continue;
      }

      fields[fieldName] = this.buildFieldDefinition(fieldName, fieldDef, opts);
    }
    return fields;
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
   * Junction tables for many-to-many relations, and the Drizzle relations for
   * single ones (their foreign key is a column, see `contentColumns`).
   */
  createRelationTables(slug, mainTableName, allFields, entityInfo) {
    const tables = [];

    for (const [fieldName, fieldDef] of Object.entries(allFields)) {
      if (fieldDef.type !== 'relation') continue;

      const relation = fieldDef.relation;
      if (!relation) continue;

      const targetTable = this.resolveTargetTable(relation);
      if (relation.type === 'many-to-many') {
        tables.push(
          this.tableGen.createJunctionTable(
            this.storage.defaultJunctionTable(slug, fieldName),
            mainTableName,
            targetTable,
            entityInfo
          )
        );
        continue;
      }

      // Both one-to-one and one-to-many read as many-to-one from this side
      this.tableGen.metadata.addRelation({
        fromTable: mainTableName,
        toTable: targetTable,
        type: 'many-to-one',
        foreignKey: fieldName,
        references: 'id'
      });
      if (relation.type === 'one-to-many') {
        // And the target lists everything pointing at it
        this.tableGen.metadata.addRelation({
          fromTable: targetTable,
          toTable: mainTableName,
          type: 'one-to-many',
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
    const target = relation.targetGlobal
      ? ['global', relation.targetGlobal]
      : relation.targetCollection
        ? ['collection', relation.targetCollection]
        : null;
    if (!target) throw new Error(`Invalid relation: ${JSON.stringify(relation)}`);
    const targetTable = `${target[0]}_${target[1]}`;
    if (!this.tableGen.metadata.getTableMetadata(targetTable)) {
      console.warn(
        `Warning: Relation target table '${targetTable}' not found in metadata. Available ${target[0]} tables:`,
        this.tableGen.metadata.getTablesByType(target[0]).map((t) => t.name)
      );
    }
    return targetTable;
  }

  /**
   * Build a single field definition with proper constraints
   */
  buildFieldDefinition(fieldName, fieldDef, opts = {}) {
    const options = {
      notNull: opts.relaxed ? false : fieldDef.required,
      default: fieldDef.default,
      unique: opts.relaxed ? false : fieldName === 'slug'
    };

    // parent_id should never be required (top-level items have no parent)
    if (fieldName === 'parent_id') {
      options.notNull = false;
      delete options.default;
    }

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
