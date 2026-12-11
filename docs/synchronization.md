# Synchronization (planned, Phase 5)

This document will describe the offline-first sync protocol.

## Principles

- Client generates submission UUIDs before saving locally.
- Local save never depends on network availability.
- Server is the source of truth for synchronized records.
- Sync is idempotent (unique constraint on submission UUID).
- Batch endpoint returns per-item results; partial success is allowed.
- Local data is deleted only after server confirmation.

## Planned flow

1. Client queues pending submissions in IndexedDB.
2. On connectivity/start/manual trigger, client POSTs a batch to `/api/sync/submissions`.
3. Server authenticates, authorizes, validates against the referenced form version, upserts by UUID transactionally.
4. Server returns per-submission statuses.
5. Client marks confirmed items as synced; failures remain queued with error details.
