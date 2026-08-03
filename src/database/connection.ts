import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { getConfig } from '../lib/config';
import { runMigrations } from './migrations';

let sharedDatabase: Database.Database | undefined;

export function createConnection(
  filename: string,
  options: { legacyGuildId?: string; migrationsDirectory?: string } = {},
): Database.Database {
  if (filename !== ':memory:') {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }

  const database = new Database(filename);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');
  database.pragma('busy_timeout = 5000');
  runMigrations(database, options.migrationsDirectory);

  if (options.legacyGuildId) {
    backfillLegacyGuild(database, options.legacyGuildId);
  }

  return database;
}

function backfillLegacyGuild(database: Database.Database, guildId: string): void {
  const tables = [
    'announcements',
    'feedback',
    'dm_sessions',
    'rsvps',
    'digest_subscribers',
    'challenges',
    'challenge_submissions',
    'scores',
    'monthly_archive',
    'guild_scores',
    'guild_digest_subscribers',
    'guild_dm_sessions',
  ];
  const backfill = database.transaction(() => {
    for (const table of tables) {
      database.prepare(`UPDATE ${table} SET guild_id = ? WHERE guild_id = ''`).run(guildId);
    }
  });
  backfill();
}

export function getDatabase(): Database.Database {
  if (!sharedDatabase) {
    const config = getConfig();
    const filename =
      config.DATABASE_PATH ?? path.resolve(__dirname, '../../data/dcism-helper.sqlite');
    sharedDatabase = createConnection(filename, { legacyGuildId: config.DISCORD_GUILD_ID });
  }
  return sharedDatabase;
}

export function closeDatabase(): void {
  if (sharedDatabase?.open) {
    sharedDatabase.close();
  }
  sharedDatabase = undefined;
}

export function checkDatabaseHealth(database = getDatabase()): {
  integrity: string;
  foreignKeyViolations: number;
} {
  const integrity = (database.pragma('integrity_check', { simple: true }) as string) ?? 'unknown';
  const violations = database.pragma('foreign_key_check') as unknown[];
  return { integrity, foreignKeyViolations: violations.length };
}
