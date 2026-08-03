import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { removeExpiredBackups } from '../src/database/backup';

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('backup retention', () => {
  it('removes only expired files with generated backup names', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dcism-backups-'));
    directories.push(directory);
    const oldBackup = path.join(directory, 'dcism-helper-2026-01-01T00-00-00.000Z.sqlite');
    const unrelated = path.join(directory, 'keep-me.sqlite');
    fs.writeFileSync(oldBackup, 'backup');
    fs.writeFileSync(unrelated, 'unrelated');
    fs.utimesSync(oldBackup, new Date(0), new Date(0));
    fs.utimesSync(unrelated, new Date(0), new Date(0));

    expect(removeExpiredBackups(directory, 14, Date.now())).toBe(1);
    expect(fs.existsSync(oldBackup)).toBe(false);
    expect(fs.existsSync(unrelated)).toBe(true);
  });
});
