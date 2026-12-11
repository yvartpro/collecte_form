# Database

## Engine

- MySQL (mysql2 driver)
- Sequelize ORM
- Schema managed exclusively via Sequelize CLI migrations (`npm run db:migrate`)

## Current schema (Phase 2 foundation)

The initial migration (`backend/src/migrations/20261211000000-initial-schema.cjs`) creates:

- `users` — accounts (bcrypt password_hash, status, email_verified_at)
- `organizations` — tenant/workspace container
- `organization_members` — user <-> organization membership + role (owner/administrator/researcher/investigator)
- `projects` — projects within an organization
- `project_members` — user <-> project membership + role (manager/researcher/investigator)
- `forms` — form container per project
- `form_versions` — immutable, versioned JSON `definition` (the dynamic form schema); forms point to latest/published version
- `project_form_assignments` — assigns a form to a user within a project
- `devices` — known client devices (for sync tracking)
- `submissions` — collected data; `answers` is JSON and `client_submission_id` is a unique client-generated UUID for idempotent sync
- `sync_logs` — sync batch audit records

## Key design rules

- **No dynamic tables per form.** Form definitions are JSON in `form_versions.definition`. Submission answers are JSON in `submissions.answers`.
- **Version immutability.** Submissions reference `form_version_id`; published versions must not be mutated (new changes => new version).
- **Idempotent sync.** `submissions.client_submission_id` is UNIQUE; the server upserts/returns existing on retry.
- **Isolation.** Every project belongs to an organization; access is enforced via organization/project membership.

## Commands

Run from the project root:

```bash
npm run db:migrate
npm run db:migrate:undo
npm run db:seed
```
