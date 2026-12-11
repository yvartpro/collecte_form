# Database (Phase 1)

## Engine

- MySQL (mysql2 driver)
- Sequelize ORM
- Schema managed exclusively via Sequelize CLI migrations

## Current state

Phase 1 establishes the database configuration and migration/seed infrastructure.
No domain tables are created yet (they land in Phase 2: users, organizations, memberships, projects).

## Conventions (to follow in all migrations)

- UUID primary identifiers for business entities exposed across systems (submissions use client-generated UUIDs).
- `underscored: true` column naming.
- Timestamps (`created_at`, `updated_at`) on all tables.
- Foreign keys with explicit `onDelete`/`onUpdate` rules.
- Indexes on foreign keys, lookup fields, and sync-critical columns (e.g. `submissions.uuid` unique).
- JSON columns for dynamic form definitions and submission answers (never dynamic tables per form).

## Commands

Run from `backend/`:

```bash
npx sequelize-cli db:migrate
npx sequelize-cli db:migrate:undo
npx sequelize-cli db:seed:all
```
