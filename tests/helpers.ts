import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { createConnection } from '../src/database/connection';

export const TEST_GUILD_ID = '123456789012345678';
export const OTHER_GUILD_ID = '223456789012345678';

export function createTestDatabase(): {
  database: Database.Database;
  cleanup: () => void;
} {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dcism-helper-test-'));
  const database = createConnection(path.join(directory, 'test.sqlite'), {
    legacyGuildId: TEST_GUILD_ID,
    migrationsDirectory: path.resolve(__dirname, '../migrations'),
  });
  return {
    database,
    cleanup: () => {
      database.close();
      fs.rmSync(directory, { recursive: true, force: true });
    },
  };
}
