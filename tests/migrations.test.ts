import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/database/migrations';

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('database migrations', () => {
  it('runs every migration in order and is idempotent', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dcism-migrations-'));
    directories.push(directory);
    const database = new Database(path.join(directory, 'db.sqlite'));
    const migrationsDirectory = path.resolve(__dirname, '../migrations');

    const first = runMigrations(database, migrationsDirectory);
    const second = runMigrations(database, migrationsDirectory);
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as Array<{ name: string }>;

    expect(first.currentVersion).toBe(7);
    expect(first.applied).toHaveLength(7);
    expect(second.applied).toEqual([]);
    expect(tables.map((row) => row.name)).toContain('audit_logs');
    expect(tables.map((row) => row.name)).toContain('score_ledger');
    expect(tables.map((row) => row.name)).toContain('announcement_links');
    database.close();
  });

  it('does not mark a failed migration as applied', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dcism-bad-migration-'));
    directories.push(directory);
    fs.writeFileSync(path.join(directory, '001_invalid.sql'), 'THIS IS NOT SQL;');
    const database = new Database(':memory:');

    expect(() => runMigrations(database, directory)).toThrow();
    const count = (
      database.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get() as {
        count: number;
      }
    ).count;
    expect(count).toBe(0);
    database.close();
  });
});
