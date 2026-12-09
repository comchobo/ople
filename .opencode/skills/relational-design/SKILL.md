---
name: relational-design
description: Use when changing backend/models or Alembic migrations to design and verify relational keys, dependencies and data preservation.
---

- State each table's grain (what one row means), minimal candidate keys and functional dependencies. Derive them from product behavior, not sample data.
- 1NF: store one domain value per cell. Move repeating facts into child rows; scope their identity and meaningful order to the parent. Do not hide lists in JSON, delimited strings or numbered columns.
- 2NF: check every composite candidate key, including alternate keys behind a surrogate ID. Move non-prime facts determined by a proper subset to the relation for that determinant.
- Enforce identity, optionality and references with PK, UNIQUE, NOT NULL and FK constraints. Choose delete behavior from ownership; preserve independent historical facts. Add domain checks for stable invariants.
- Keep storage separate from the API shape. Verify order, optional versus empty collections, snapshots and concurrent writers. Check query counts for nested collections.
- Backfill before dropping old columns. Exercise upgrade and downgrade with populated PostgreSQL data and test invalid writes against the migrated database. Passing tests alone cannot establish functional dependencies.
