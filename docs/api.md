# API (Phase 1)

Base URL: `/api`

## Health

### `GET /api/health`

Returns service health and database connectivity status.

- `200` when the database is reachable
- `503` when the database is unreachable (API is up but degraded)

Example response:

```json
{
  "status": "ok",
  "app": "Collecte",
  "env": "development",
  "timestamp": "2026-01-01T00:00:00.000Z",
  "uptimeSeconds": 12,
  "database": { "status": "ok" }
}
```

## Planned modules (later phases)

- `/api/auth` — registration, login, logout, password reset
- `/api/organizations` — org management and memberships
- `/api/projects` — projects and assignments
- `/api/forms` — form builder, versions, publishing
- `/api/sync` — offline package download and batch submission sync
