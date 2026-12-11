# Collecte — Offline-First Dynamic Data Collection Platform

Collecte is a reusable, offline-first data collection platform (PWA) for building dynamic questionnaires, assigning investigators, collecting data in the field without internet access, and synchronizing submissions to a central server.

It is designed as a **generic platform**, not a single-purpose survey app. New projects and forms can be created without changing source code, adding database tables, or writing migrations.

## Tech stack (mandated)

- **Backend:** Node.js, Express.js, MySQL, mysql2, Sequelize ORM, Sequelize CLI, JavaScript ES Modules (ESM), JWT auth, bcrypt
- **Frontend:** HTML5, Tailwind CSS (local build), Vanilla JavaScript (ESM), Fetch API, Service Workers, IndexedDB via Dexie.js
- **Database:** MySQL with Sequelize CLI migrations (no `sequelize.sync()` as schema management)

## Project structure

Single `package.json` and a single `node_modules/` at the project root (shared by backend and frontend tooling).

```
package.json              # shared deps/scripts (backend + tailwind)
.sequelizerc              # Sequelize CLI paths (backend/src/*)
.env.example
backend/                  # Express API (ESM)
  src/
    config/               # env + sequelize config (ESM + CJS bridge for CLI)
    database/             # sequelize instance
    models/               # Sequelize models (auto-loaded by index.js)
    migrations/           # Sequelize CLI migrations (CJS)
    seeders/              # Sequelize CLI seeders (CJS)
    controllers/
    services/
    repositories/
    routes/
    middleware/
    validators/
    utils/
    jobs/
    app.js
    server.js
frontend/                 # Static PWA (framework-free), served by the API
  public/                 # served at /
    index.html
    manifest.json
    sw.js
    assets/
  src/
    js/                   # ES modules (core/api/auth/db/sync/forms/...)
    css/input.css         # Tailwind source
  tailwind.config.js
docs/
```

Runtime routing:
- `/` -> frontend (`frontend/public/index.html`, SPA fallback for non-API routes)
- `/api` -> API index
- `/api/*` -> API routes (e.g. `/api/health`)

## Phase 1 (Foundation) — status

This commit delivers the Phase 1 foundation:

- Git repo initialized with a clean project layout
- Backend: Express app (ESM), health endpoint (`GET /api/health`), centralized error handling, security/rate-limit middleware, env config
- Database: Sequelize + mysql2 configured, Sequelize CLI wired (`.sequelizerc` + CJS config bridge), migrations/seeders folders ready
- Frontend: static HTML shell, Tailwind CSS local build pipeline, PWA manifest + minimal service worker stub, basic JS entry point with network indicator and API health check
- Express configured to serve the frontend build in production

### Prerequisites

- Node.js 20+ (tested with v22)
- npm
- MySQL 8+ (or MariaDB 10.6+)

### 1. Create the database

```sql
CREATE DATABASE collecte_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. Install dependencies (shared)

```bash
cp .env.example .env
# Edit .env with your MySQL credentials and a real JWT_SECRET
npm install
```

One `package.json` / one `node_modules` at the project root is used by both the backend and the frontend build.

### 3. Build the frontend CSS

```bash
npm run build        # builds frontend/public/styles.css
# or during development:
npm run dev:css      # watch mode
```

> Note: `frontend/public/styles.css` is a build artifact and is git-ignored. Run `npm run build` before starting the server.

### 4. Run the server

```bash
npm run dev          # watch mode
# or
npm start
```

The server starts on `http://localhost:3000` by default.

- `/` — frontend (serves `frontend/public/`, SPA fallback for non-API routes)
- `/api` — API index
- `/api/health` — health check

### Sequelize CLI (migrations/seeders)

Run from the project root (uses `.sequelizerc`):

```bash
npm run db:migrate
npm run db:migrate:undo
npm run db:seed
```

Migrations and seeders live in `backend/src/migrations` and `backend/src/seeders` and are written as CommonJS (`module.exports`) so they work with sequelize-cli. Application code remains ESM.

## Development workflow (phases)

1. **Foundation** (this phase) — project skeleton, Express, Sequelize, Tailwind, PWA shell
2. **Auth & database** — users, orgs, memberships, JWT auth, RBAC
3. **Dynamic form engine** — form builder, renderer, versioning, conditional logic
4. **PWA & local database** — Dexie/IndexedDB, offline drafts/submissions, SW caching
5. **Synchronization** — batch sync API, idempotency, conflict/partial-failure handling
6. **Management dashboard** — projects/forms/investigators/submissions/analytics/exports
7. **Security & production readiness** — hardening, tests, deployment docs

## Key architectural rules

- Form definitions are **application data** (JSON), not database schema. No dynamic tables/migrations per form.
- Every submission gets a client-generated UUID for idempotent sync.
- Submissions are tied to an immutable form version.
- Offline-first: local save never depends on the network; server is the source of truth for synced records.

## License

TBD.
