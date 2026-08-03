import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { logger } from '../lib/logger';

interface MigrationRow {
  version: number;
  name: string;
}

const MIGRATION_FILE_PATTERN = /^(\d{3,})_([a-z0-9_]+)\.sql$/;

export interface MigrationResult {
  applied: string[];
  currentVersion: number;
}

export function runMigrations(
  database: Database.Database,
  migrationsDirectory = path.resolve(__dirname, '../../migrations'),
): MigrationResult {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const files = fs
    .readdirSync(migrationsDirectory)
    .filter((file) => MIGRATION_FILE_PATTERN.test(file))
    .sort();
  const appliedRows = database
    .prepare('SELECT version, name FROM schema_migrations ORDER BY version')
    .all() as MigrationRow[];
  const appliedVersions = new Set(appliedRows.map((row) => row.version));
  const applied: string[] = [];

  for (const file of files) {
    const match = MIGRATION_FILE_PATTERN.exec(file);
    if (!match) continue;
    const version = Number(match[1]);
    const name = match[2];
    if (appliedVersions.has(version)) continue;

    const sql = fs.readFileSync(path.join(migrationsDirectory, file), 'utf8');
    const migrate = database.transaction(() => {
      database.exec(sql);
      database
        .prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)')
        .run(version, name);
    });

    migrate();
    applied.push(file);
    logger.info(
      { event: 'database.migration.applied', version, name },
      'Database migration applied',
    );
  }

  const currentVersion =
    (
      database
        .prepare('SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations')
        .get() as { version: number }
    ).version ?? 0;

  return { applied, currentVersion };
}
