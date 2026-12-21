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

The unified game API stores one career per account and game in `game_states` and one personal best per account, game, and board in `game_scores`. Public standings use the score records. Uploaded career medals and unlocks remain personal. Signed-in score submissions queue locally after a failed upload and retry on reconnection or sign-in. The queue is scoped to the original account. Current score validation checks plausibility, and ranked play with server-verified results is a separate milestone.

The old Kerb `/career` and `/records` endpoints have been retired. The configured database was checked before removal and both legacy collections were empty. For another environment, check those collections before deploying and migrate any existing data. Older global ranking rows are hidden until regenerated from a score submission.

## Verification

```sh
npm run verify
npx playwright install chromium
MONGODB_URI= npm run test:e2e
```

The browser suite uses guest flows and mocked account responses. Use a separate test database for a live authenticated save and restore check before deployment. See the [platform blueprint](game-engine/multi_game_web_platform_architecture.md) and [task checklist](tasks/todo.md) for the remaining milestones.
