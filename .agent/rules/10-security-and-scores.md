---
trigger: model_decision
description: Account persistence, ephemeral guest sessionStorage, signed run-session anti-cheat, and server plugin bounds.
---

# 10 — Security, Persistence & Score Integrity

- **Guest Erasure vs. Cloud Persistence**:
  - Use `createAccountStateController` (`src/lib/platform/progression/game-storage.ts`) writing active state to `sessionStorage` (`sq_game_v1_<slug>/${owner ?? 'guest'}`). Never write guest saves to `localStorage` so closing a guest browser session wipes guest state cleanly.
  - Persist signed-in progress to MongoDB (`PUT /api/games/[slug]/state`) using `X-Sidequest-Account` mismatch checks (`403`), optimistic `revision` concurrency (`mongo-revision-write.ts`), and `score-outbox.ts` retries.
  - Persist optional heavy replays (e.g., Time Trial ghosts) in IndexedDB (`replay-db.ts`) ONLY for signed-in users, cleared on `logout()`.
- **Anti-Cheat Run Tokens & Server Validation**:
  - Never accept unvalidated client scores or client-trusted `localStorage` unlocks for global rankings.
  - Issue single-use HMAC-SHA256 `runToken`s at run start via `POST /api/games/[slug]/session` (`src/lib/server/games/anti-cheat.ts`) and enforce `getMinRunDurationMs` + physics bounds inside each `GameServerPlugin`.
- **State Payload Limits**: Enforce `64 KB` max JSON size (`413`) and schema sanitization via `validateState` + monotonic `mergeStates`.
