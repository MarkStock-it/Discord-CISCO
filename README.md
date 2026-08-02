# DCISM-HELPER

A Discord bot built with Node.js, TypeScript, discord.js v14, SQLite, and Gemini for summarizing announcements and handling feedback.

## Setup

1. Copy [.env.example](.env.example) to .env and fill in the required values:
   - `DISCORD_TOKEN`
   - `DISCORD_CLIENT_ID`
   - `DISCORD_GUILD_ID`
   - `DISCORD_ANNOUNCEMENT_CHANNEL_ID`
   - `DISCORD_OWNER_ROLE_ID` (optional, if you want a role-based owner check)
   - `GEMINI_API_KEY`
   - `OWNER_ID`

2. Install dependencies:
   - `npm install`

3. Build and run:
   - `npm run build`
   - `npm run dev`

The bot will create a local SQLite database in the `data/` folder on first run.