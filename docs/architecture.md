# Architecture (Phase 1)

## Overview

Collecte is a reusable, offline-first data collection platform. It is built as a
framework-free PWA backed by an Express/MySQL API.

The core design principle is that **form definitions are application data, not
database schema**. A form is stored as a versioned JSON definition; submissions
store answers as JSON and reference the exact form version used during
collection. This allows completely different projects/forms to coexist without
any per-form tables or migrations.

## Components

- **Backend (`backend/`)**: Node.js + Express (ESM). Owns authentication,
  authorization, data validation, persistence, and synchronization. Serves the
  built frontend in production.
- **Frontend (`frontend/`)**: Static HTML + Tailwind CSS + vanilla JS (ESM).
  Will host the dynamic form builder/renderer, IndexedDB storage (Dexie), and
  the sync engine. No React/Vue/Angular.
- **Database**: MySQL with Sequelize ORM. Schema changes go through Sequelize
  CLI migrations only.

## Data model (planned)

Hierarchy:

Platform -> Users -> Organizations -> Projects -> Forms -> Form Versions -> Submissions

Key tables (to be created in later phases): `users`, `organizations`,
`organization_members`, `projects`, `project_members`, `forms`,
`form_versions`, `form_fields` (optional if fully JSON), `project_form_assignments`,
`submissions`, `devices`, `sync_logs`.

Submissions carry a client-generated UUID and a `form_version_id` so sync is
idempotent and historical records remain interpretable.

## Offline/sync (planned)

- Service Worker caches app shell/static assets.
- Dexie stores downloaded projects/forms, drafts, pending submissions, and a
  sync queue in IndexedDB.
- A sync engine pushes pending submissions in batches when online, with
  per-item results and safe retries. The server is the source of truth for
  synchronized records.

## Phase 1 decisions

- ESM everywhere in application code (`"type": "module"` in backend).
- Sequelize CLI uses a CJS config bridge (`src/config/database.cjs`) and
  `migrations/seeders` are marked as CJS via local `package.json` files so CLI
  works while the app stays ESM.
- `sequelize` is not used to auto-sync schema; migrations are the only schema
  mechanism.
- Frontend is served by Express from `frontend/public` (configurable via
  `FRONTEND_DIST_PATH`).
