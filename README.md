# DCISM-HELPER

DCISM-HELPER is a TypeScript and Discord.js v14 community assistant for announcements, approval,
search, RSVP tracking, anonymous feedback, weekly digests, reminders, daily challenges, scoring,
streaks, and leaderboards. SQLite is the durable source of truth; Gemini is an optional enhancement
and never blocks non-AI features.

> Screenshots/GIFs are welcome in `docs/media/`; none are included until real server data can be
> safely redacted.

## Architecture

```mermaid
flowchart LR
  Discord[Discord API] --> Client[Discord.js client]
  Client --> Router[Interaction registry]
  Router --> Guards[Permissions and cooldowns]
  Guards --> Commands[Command and component modules]
  Commands --> Repos[Typed repositories]
  Repos --> SQLite[(SQLite + migrations)]
  Commands -. optional .-> AI[Central Gemini service]
  Jobs[Timezone-aware jobs] --> Repos
  Jobs --> Discord
```

```mermaid
flowchart TD
  I[Interaction] --> T{Type}
  T -->|Slash command| CR[Command registry]
  CR --> G[Guild / permission / cooldown guards]
  G --> E[Execute command]
  T -->|Button or modal| P[Strict custom-ID parser]
  P --> HR[Button / modal / select registry]
  T -->|Unknown| X[Ignore safely]
  E --> EH[Central error response and structured log]
  HR --> EH
```

```mermaid
sequenceDiagram
  participant Admin
  participant Bot
  participant DB
  participant Owner
  participant Channel
  Admin->>Bot: /announce + modal
  Bot->>DB: save pending announcement
  Bot->>Owner: approval buttons
  Owner->>Bot: approve
  Bot->>Channel: publish with safe mentions
  Bot->>DB: mark approved + message ID + audit
```

```mermaid
stateDiagram-v2
  [*] --> Scheduled
  Scheduled --> Running: timezone trigger
  Running --> Completed: success
  Running --> Scheduled: temporary failure/retry
  Running --> Failed: retry limit
  Running --> Skipped: overlapping execution
```

```mermaid
erDiagram
  GUILD_SETTINGS ||--o{ ANNOUNCEMENTS : configures
  ANNOUNCEMENTS ||--o{ RSVPS : receives
  ANNOUNCEMENTS ||--o{ FEEDBACK : receives
  CHALLENGES ||--o{ CHALLENGE_SUBMISSIONS : receives
  GUILD_SCORES ||--o{ SCORE_LEDGER : explains
  GUILD_SETTINGS ||--o{ AUDIT_LOGS : records
  GUILD_SETTINGS ||--o{ SCHEDULED_JOBS : owns
```

The full original-architecture review and risk list is in
[docs/ARCHITECTURE_AUDIT.md](docs/ARCHITECTURE_AUDIT.md).

## Requirements and Discord setup

- Node.js 22 or newer
- A Discord application and bot
- SQLite support (provided through `better-sqlite3`)
- Gemini API key only if AI summaries/evaluation are desired

In the Discord Developer Portal, enable the **Message Content Intent**. Invite the bot with
`bot` and `applications.commands` scopes. Grant only View Channels, Send Messages, Embed Links,
Read Message History, Add Reactions, and Use External Emojis where needed. Do not grant
Administrator.

Create `.env` from `.env.example`. `DISCORD_GUILD_ID` controls development command registration.
`OWNER_ID` receives approval requests and operational access. Environment channel/approval/timezone
values initialize per-guild settings; administrators can then update them with `/settings`.

## Local setup

```bash
cp .env.example .env
# Fill the required Discord values in .env
nvm use
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run dev
```

The default database is `data/dcism-helper.sqlite`; override it with `DATABASE_PATH`. At startup,
numbered SQL migrations in `migrations/` run in order inside transactions and are tracked in
`schema_migrations`. Existing legacy rows are backfilled to `DISCORD_GUILD_ID`. Back up the data
directory before deploying a release that contains migrations.

## Commands and permissions

| Command                                            | Purpose                                                | Access                    |
| -------------------------------------------------- | ------------------------------------------------------ | ------------------------- |
| `/announce`                                        | Create an announcement; optionally request approval    | Administrator/bot manager |
| `/edit`                                            | Edit and republish announcement content                | Administrator/bot manager |
| `/delete`                                          | Confirm and delete an announcement plus dependent rows | Administrator/bot manager |
| `/find`                                            | Search approved announcements                          | Member                    |
| `/rsvps`                                           | List announcement RSVPs                                | Administrator/bot manager |
| `/feedback`                                        | Send named or anonymous feedback                       | Member                    |
| `/digest subscribe\|unsubscribe`                   | Set weekly digest preference                           | Member                    |
| `/challenge`                                       | Post a challenge immediately                           | Administrator/bot manager |
| `/leaderboard`, `/myscore`                         | View challenge scores                                  | Member                    |
| `/settings view\|channel\|role\|timezone\|feature` | Configure a guild                                      | Administrator/bot manager |
| `/audit recent\|user\|action`                      | Review administrative history                          | Administrator/bot manager |
| `/system status\|health\|jobs\|version\|backup`    | Operations and online backup                           | Bot owner                 |

Private/admin responses are ephemeral. Announcement and leaderboard mentions use explicit
`allowedMentions`. Anonymous feedback stores a one-way pseudonym rather than a Discord user ID and
moderator notifications omit identity.

## AI behavior

Gemini calls have bounded input/output, timeouts, capped exponential retries, structured response
validation, and safe fallbacks. Stored/user content is delimited as untrusted data in prompts.
When Gemini is disabled, announcements use a truncated original overview and challenge generation
uses a local fallback prompt. AI output is never published as an official announcement without the
normal administrator/approval flow.

## Scheduled jobs

Daily challenge (09:00), weekly digest (Monday 08:00), and monthly reset (day 1 at 00:05) use each
guild's IANA timezone. Reminder polling uses UTC instants. A job manager prevents overlapping
in-process executions and stops tasks during graceful shutdown. `scheduled_jobs` is ready for the
next phase's durable worker, but current recurring cron triggers are still in-process.
When `BACKUPS_ENABLED=true`, an online SQLite backup runs daily at 03:00 and retention is enforced
only for safely named files in `BACKUP_DIR`. The owner can run `/system backup` at any time.

## Testing and quality

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:coverage
npm run build
npm run check
```

Tests use isolated temporary SQLite databases and require no Discord or Gemini secrets. CI runs the
same checks plus a high-severity dependency audit.

## Production deployment

### PM2

```bash
nvm install 22
npm ci
npm run check
npm prune --omit=dev
NODE_ENV=production pm2 start ecosystem.config.cjs
pm2 save
```

Keep `.env` readable only by the service account. Store `data/` on persistent storage, make regular
SQLite online backups, and rotate logs outside the repository. Set `BACKUPS_ENABLED=true` and
verify that `BACKUP_DIR` is on durable storage.

### Docker Compose

```bash
cp .env.example .env
# Fill .env, then:
docker compose build
docker compose up -d
docker compose ps
docker compose logs --tail=100 bot
```

The named `bot-data` volume persists `/app/data`; never move the SQLite file into the disposable
container layer. Back up that volume while using SQLite's online backup mechanism or after stopping
the container. Restore by stopping the service, preserving the damaged file separately, placing a
verified database at `/app/data/dcism-helper.sqlite`, and starting the service.

## Troubleshooting

- **Commands do not appear:** verify client/guild IDs, bot scope, and command registration logs.
- **DM questions fail:** members must allow server DMs; non-AI functions continue to work.
- **Database locked:** run one bot process per database and keep the file on a local persistent
  filesystem rather than NFS.
- **Migrations fail:** startup stops without marking the migration applied. Restore the backup,
  correct the migration/data issue, and retry.
- **Wrong schedule time:** use `/settings timezone` with an IANA zone such as `Asia/Manila`.

## Privacy, security, and roadmap

The bot stores IDs needed for announcements, RSVPs, subscriptions, challenges, scores, sessions,
and audit accountability. Feedback marked anonymous uses a pseudonym. Raw feedback and DM contents
are excluded from structured logs. User export/deletion, broader retention automation, durable
scheduled-job claiming, drafts/templates/events, FAQ, tickets, onboarding, polls, study
tools, profiles, and achievements remain intentionally deferred; see the audit document for the
exact scope.

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). No license is declared yet;
the repository owner should choose one explicitly before third-party redistribution.
