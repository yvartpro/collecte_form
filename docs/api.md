# API

Base URL: `/api`

All `/api/*` responses are JSON. Authenticated endpoints require either:
- `Authorization: Bearer <jwt>` header, or
- `access_token` httpOnly cookie (set by login/register).

## Health

- `GET /api/health` — service + DB status (`200` ok, `503` degraded)

## Auth

- `POST /api/auth/register` — `{ first_name, last_name, email, phone?, password }` -> `{ user, token }` (+ sets cookie)
- `POST /api/auth/login` — `{ email, password }` -> `{ user, token }` (+ sets cookie)
- `POST /api/auth/logout` — clears cookie
- `GET /api/auth/me` — current user (auth required)

## Organizations (auth required)

- `POST /api/organizations` — create org (creator becomes owner)
- `GET /api/organizations` — list orgs for current user
- `GET /api/organizations/:id` — org detail + members (membership required)
- `GET /api/organizations/:id/members` — list members
- `POST /api/organizations/:id/members` — add member `{ user_id? | email?, role }` (owner/admin)

## Projects (auth required, org/project membership enforced)

- `POST /api/projects` — `{ organization_id, name, ... }`
- `GET /api/projects` — list accessible projects (optional `?organization_id=`)
- `GET /api/projects/:id` — project detail + members
- `PATCH /api/projects/:id` — update (manager/researcher)
- `GET /api/projects/:id/members` — list members
- `POST /api/projects/:id/members` — add member `{ user_id? | email?, role }`

## Forms (auth required)

- `POST /api/forms` — `{ project_id, title, description?, definition? }` (creates form + v1)
- `GET /api/forms/project/:projectId` — list forms for a project
- `GET /api/forms/:id` — form detail + versions
- `GET /api/forms/:id/published` — published version
- `POST /api/forms/:id/versions` — `{ definition, publish? }` create new version
- `POST /api/forms/:id/versions/:versionId/publish` — publish a version

## Submissions (auth required)

- `POST /api/submissions` — create a submission (idempotent on `client_submission_id`)
  - body: `{ client_submission_id, project_id, form_id, form_version_id, answers, status?, collected_at?, submitted_at?, device_id? }`
- `GET /api/submissions/project/:projectId` — list submissions for a project (manager/researcher)

## Sync (auth required)

- `POST /api/sync/submissions` — batch push
  - body: `{ device?: { uuid, label?, platform?, metadata? }, submissions: [ ...submissionPayloads ] }`
  - returns per-item results; idempotent by `client_submission_id`

## Notes

- This is the Phase 2/3 foundation API. Validation, file uploads, offline-package download, richer RBAC, and full sync/download flows are expanded in later phases.
