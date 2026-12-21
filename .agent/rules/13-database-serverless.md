---
trigger: model_decision
description: MongoDB serverless connection pooling, out-of-band indexes, 40-game schema boundaries, optimistic concurrency, and retention rules.
---

# 13 — Database & Serverless Persistence Rules

Applies to `src/lib/server/db/*`, `src/lib/server/repositories/*`, and `src/lib/server/services/*`.

## 1. Serverless Connection Management

- **Singleton Client Across Warm Invocations**: Cache the `MongoClient` promise on `globalThis` via `Symbol.for(...)`, clearing the cache on connection failure and socket close so dropped clients never stay pinned.
- **Conservative Pool Sizing**: Keep `maxPoolSize <= 5`, `minPoolSize: 0`, `maxIdleTimeMS <= 60_000`, and short selection/connect timeouts (`5_000 ms`) per serverless worker to prevent exhausting MongoDB Atlas connection caps during traffic spikes.
- **No Unconditional SSR DB Connections**: Do not connect to MongoDB inside `hooks.server.ts` on anonymous requests or static pages without a session cookie.

## 2. Index Discipline & Migration Separation (Zero Runtime DDL)

- **Never Run `createIndex()` on Request Paths**: Application request handlers MUST NOT execute `createIndex()` at runtime. Readiness probes (`/api/health` via `pingMongoDatabase()`) use MongoDB Node v7 `{ timeoutMS }` and never call `ensureIndexesInDevIfRequested`. Production DB credentials should hold least-privilege read/write roles without DDL permissions.
- **Explicit Migration / Index Script**: Maintain indexes and backfills out of band (`scripts/db-indexes.mjs`, `scripts/migrate.ts`). Exercise the same entry point used for deployment with legacy fixtures, a dry run, and a rerun. Process large backfills in bounded cursor batches.
- **Every Query Must Match an Index**: Verify compound/partial/TTL index coverage before merging any repository query (`users`, `sessions`, `auth_tokens`, `support_tickets`, `game_states`, `game_scores`, `game_period_scores`, `global_rankings`, `run_tokens`, `rate_limits`, `game_flags`, plus `_id`-keyed `game_telemetry_daily`).

## 3. Schema Design for 40+ Games

- **Single Shared Collections (`game_states`, `game_scores`, optional `game_levels`)**: Do NOT create per-game collections (e.g., never `kerb_tracks`, `skyhook_courses`, or `shooter_maps`). Partition logically via indexed `(gameSlug, boardKey)` or `(gameSlug, levelId, version)`.
- **Static Built-In Levels vs. Shared `game_levels` Collection**: Keep built-in, versioned level/track definitions as lazy-loaded static TypeScript/JSON inside `src/lib/games/<slug>/` for zero-latency CDN caching, offline/guest play, and deterministic server anti-cheat. Use ONE shared MongoDB `game_levels` collection (`{ gameSlug, levelId, version, status, sortOrder, payload }`, plugin-validated, `Cache-Control: s-maxage=300`) **only** for live-ops, CMS-published, daily rotating, or user-generated levels — always retaining static fallback when DB is unavailable.
- **No Unbounded Document Growth**: Never store unbounded arrays (`winIds`, match histories) inside `users`, `game_states`, or `global_rankings`. Enforce the `64 KB` payload cap **post-merge** as well as pre-parse.
- **Strict Projections & Bounded Lists**: Overview/list queries (`listUserGameStates`) MUST project away heavy `state` blobs when only summaries/metrics are needed; leaderboard queries MUST enforce `.limit(<= 50)` or cursor pagination.

## 4. Concurrency, Atomic Writes & Retention

- **Optimistic Revision Concurrency**: Use compare-and-swap `revision` predicates (`mongo-revision-write.ts`) with `E11000` duplicate-key handling and bounded retries; keep score + ranking rollups atomic or idempotently recoverable.
- **Operation failure and retries**: Use bounded database operation budgets on request paths. Coalesce refreshes that share a cache key. For a write spanning collections, define the committed outcome that a duplicate request receives, and test a failure between each persisted step. Use the appropriate MongoDB topology when testing transaction recovery.
- **TTL & GDPR Deletion Readiness**: All ephemeral collections (`sessions`, `auth_tokens`, `run_tokens`, `rate_limits`) MUST carry `expiresAt` TTL indexes; every user-owned collection must support deterministic export and cascading deletion by `userId`.
