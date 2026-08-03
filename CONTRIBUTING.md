# Contributing

Use Node.js 22 and create branches named `feature/short-name`, `fix/short-name`, or
`docs/short-name`. Keep commits focused and use imperative summaries such as
`Fix duplicate challenge awards`.

Before opening a pull request:

```bash
npm ci
npm run check
```

Add a numbered migration for schema changes. Migrations must be additive, transactional,
idempotent at the runner level, and tested against both a fresh database and an existing schema.
Never commit `.env`, tokens, production databases, feedback contents, exports, or backups.

Commands belong in `src/commands`, persistence belongs in repositories, and interaction custom
IDs must use `namespace:action:entityId`. Keep Discord replies within platform limits, use
ephemeral replies for private administration, and specify `allowedMentions`.
