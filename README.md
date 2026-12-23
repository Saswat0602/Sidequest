# Side Quest

Side Quest is a SvelteKit browser game portal built with Svelte 5, TypeScript, Tailwind CSS v4, and MongoDB. The hub lives at `/`, with lazy-loaded playable titles at `/games/kerb-racing`, `/games/ping-pong`, and `/games/neon-dash`.

## Development

```sh
npm install
npm run dev
```

Guests can play without MongoDB. Their career stays in the current tab's session storage. Configure MongoDB to enable accounts, cloud saves, and public standings.

## MongoDB and accounts

Copy `.env.example` to `.env` and set the following values.

| Variable                                   | Purpose                                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`                              | Private connection string for the database user.                                                    |
| `MONGODB_DB_NAME`                          | Database name. Defaults to `side_quest`.                                                            |
| `AUTH_SESSION_SECRET`                      | Stable random secret for signing session cookies.                                                   |
| `AUTH_ENCRYPTION_KEY`                      | Separate stable random secret for encrypted account data.                                           |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google sign-in credentials. Register `/api/auth/google/callback` on the deployment origin. |

Use separate databases for development, testing, and production. Score submissions require a MongoDB replica set or sharded deployment. Run `npm run db:indexes` with credentials that can create indexes before deploying the application. The command creates the unique index for submission receipts. [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)

Set `CRON_SECRET` in the Vercel project before deploying. The account deletion job uses it to authorize scheduled retries of unfinished deletions. [Vercel Cron security](https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs)

The unified game API stores one career per account and game in `game_states` and one personal best per account, game, and board in `game_scores`. Public standings use the score records. Uploaded career medals and unlocks remain personal. Signed-in score submissions queue locally after a failed upload and retry on reconnection or sign-in. The queue is scoped to the original account. Neon Dash replays verified inputs in a bounded server worker. Leaderboards label scores backed only by a summary.

The old Kerb `/career` and `/records` endpoints have been retired. The configured database was checked before removal and both legacy collections were empty. For another environment, check those collections before deploying and migrate any existing data. Older global ranking rows are hidden until regenerated from a score submission.

## Verification

`npm run verify` checks types, lint, unit tests, the production build and the 500,000-byte limit per client JavaScript file. `npm run verify:full` adds dependency audits and the guest browser matrix, including route transfer budgets.

Run the release gate against a disposable MongoDB replica set. Replace the example URI with the test primary and replica set name.

```sh
npx playwright install chromium webkit
TEST_MONGODB_URI='mongodb://127.0.0.1:27017/?replicaSet=sidequestCI' npm run verify:release
```

The release command checks the replica set and runs transaction recovery and live migration fixtures, full guest verification, coverage and authenticated Chromium tests. CI reports these gates separately. The migration fixture runs `npm run db:migrate -- --dry-run`, resumes interrupted data and verifies that a second live run finds no eligible rows.

Before deployment, run `npm run db:indexes` on the target database, review the migration dry run and run `npm run db:migrate` for legacy rankings and save metrics.
