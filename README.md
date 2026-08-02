# DCISM-HELPER

A Discord bot built with Node.js, TypeScript, discord.js v14, SQLite, and Gemini for summarizing announcements, handling feedback, and running daily challenge / reminder flows.

## Setup

1. Copy [.env.example](.env.example) to .env and fill in the required values:
   - `DISCORD_TOKEN` — bot token from the Discord developer portal
   - `DISCORD_CLIENT_ID` — application client ID
   - `DISCORD_GUILD_ID` — target server ID for slash-command registration
   - `DISCORD_ANNOUNCEMENT_CHANNEL_ID` — channel used for announcement posts
   - `DISCORD_OWNER_ROLE_ID` — optional role ID that can also access owner-only commands
   - `GEMINI_API_KEY` — Google Gemini API key
   - `OWNER_ID` — Discord user ID for the bot owner
   - `REQUIRE_APPROVAL` — set to `true` if announcements should wait for approval before posting
   - `CHALLENGE_CHANNEL_ID` — optional channel for daily challenge posts
   - `TZ` — preferred timezone for scheduled jobs

2. Install dependencies:
   - `npm install`

3. Build and run:
   - `npm run build`
   - `npm run dev`

## Commands

- `/announce` — create and submit a new announcement
- `/edit` — edit an existing announcement
- `/delete` — remove an announcement and its related records
- `/find` — search recent announcements
- `/rsvps` — list RSVP participants for an announcement
- `/feedback` — send feedback to the team
- `/digest` — toggle weekly digest subscriptions
- `/leaderboard` — show the current monthly score leaderboard
- `/myscore` — show the current user's score

The bot creates a local SQLite database in the `data/` folder on first run.