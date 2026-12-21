---
trigger: model_decision
description: Account persistence, ephemeral guest sessionStorage, signed run-session anti-cheat, and server plugin bounds.
---

# 10 — Security, Persistence & Score Integrity

- **Guest Erasure vs. Cloud Persistence**:
  - Use `createAccountStateController` (`src/lib/platform/progression/game-storage.ts`) writing active state to `sessionStorage` (`sq_game_v1_<slug>/${owner ?? 'guest'}`). Never write guest saves to `localStorage` so closing a guest browser session wipes guest state cleanly.
  - Persist signed-in progress to MongoDB (`PUT /api/games/[slug]/state`) using `X-Sidequest-Account` mismatch checks (`403`), optimistic `revision` concurrency (`mongo-revision-write.ts`), and explicit acknowledgement. `score-outbox.ts` queues scores. For recoverable account save changes, specify what survives network failure, remount, and tab closure.
  - Persist optional heavy replays (e.g., Time Trial ghosts) in IndexedDB (`replay-db.ts`) ONLY for signed-in users, cleared on `logout()`.
- **Storage failure and migration** — Guard access to browser storage objects and all reads, writes, and removal. Handle IndexedDB errors, blocked opens, and aborted transactions. Use owner-scoped in-memory fallbacks for guest state, progression, pending saves, and optional replays when storage is unavailable. Preserve them across game remounts within the tab and clear them at the corresponding logout or session boundary.
  - Store a schema version in each persisted save, replay, or pending-write record. A version in the storage key or database does not identify the payload schema. Validate each payload and migrate supported older formats.
- **Anti-Cheat Run Tokens & Server Validation**:
  - Never accept unvalidated client scores or client-trusted `localStorage` unlocks for global rankings.
  - Issue single-use HMAC-SHA256 `runToken`s at run start via `POST /api/games/[slug]/session` (`src/lib/server/games/anti-cheat.ts`) and enforce `getMinRunDurationMs` + physics bounds inside each `GameServerPlugin`.
- **State Payload Limits**: Enforce `64 KB` max JSON size (`413`) and schema sanitization via `validateState` and `mergeStates`. Define how personal bests, cumulative counters, and mutable settings merge. Verify independent runs from two devices and retries with the same attempt ID. Preserve published progress through older save migrations.
