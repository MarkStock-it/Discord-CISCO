# Architecture audit

## Original system

The original bot started from one `index.ts`, registered ten guild commands at every ready event,
and routed commands and components through long conditional chains. A single eager `lib/db.ts`
created nine SQLite tables and exposed persistence functions directly to Discord handlers. Four
in-memory cron/timer jobs handled reminders, digests, challenges, and monthly resets. Gemini calls
were made directly from a shared helper with partial timeout coverage.

## Findings

- Command permissions were duplicated and differed between registration and runtime checks.
- Component IDs were parsed with unchecked string splitting and `Number`; old buttons could be
  replayed without entity/guild validation.
- Approval changed only database status and never published the approved announcement.
- RSVP reactions attempted to parse a text embed title as an announcement ID.
- Digest subscribe/unsubscribe toggled state regardless of the requested subcommand.
- Challenge first-answer, submission, score, and streak updates were separate race-prone writes.
- Domain rows lacked guild isolation; several user-primary-key tables could not represent the same
  user in more than one guild.
- Cron schedules ignored `TZ`, intervals could overlap, and none were stopped on shutdown.
- Anonymous feedback stored raw user IDs and the source dependency upgrade left Gemini imports
  uncompilable.
- Logs were unstructured and process-level failures, database close, and Discord cleanup were
  missing.
- Inputs, URLs, mentions, result sizes, and AI output shapes had inconsistent validation.
- No tests, linting, formatting check, CI, migration history, deployment image, or operational
  documentation existed.

## Implemented plan

1. Added validated configuration, Pino logging, typed errors, centralized routing and guards.
2. Added six ordered transactional migrations and repository boundaries, retaining existing data.
3. Added guild settings, audit history, persistent-job schema, composite guild identities, and a
   score ledger.
4. Corrected workflows and made scheduled job execution non-overlapping and timezone-aware.
5. Added Vitest integration tests, ESLint, Prettier, CI, and deployment documentation.

## Known deferred scope

The larger product roadmap—announcement drafts/templates/recurrence, full persistent job workers,
events, reminder preferences, feedback triage board, FAQ, tickets, onboarding, user-data
export/deletion, study/team/resource tools, polls, profiles, and achievements—is
intentionally deferred into separately reviewable modules. The schema includes foundations for
settings, audit, jobs, and score history, but documentation does not claim those deferred features
are implemented.
