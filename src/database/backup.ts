import fs from 'node:fs';
import path from 'node:path';
import { getConfig } from '../lib/config';
import { logger, toErrorContext } from '../lib/logger';
import { getDatabase } from './connection';

const BACKUP_FILE = /^dcism-helper-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z\.sqlite$/;

export async function createDatabaseBackup(): Promise<{ filename: string; removed: number }> {
  const config = getConfig();
  const databasePath =
    config.DATABASE_PATH ?? path.resolve(__dirname, '../../data/dcism-helper.sqlite');
  const backupDirectory = config.BACKUP_DIR ?? path.join(path.dirname(databasePath), 'backups');
  fs.mkdirSync(backupDirectory, { recursive: true, mode: 0o700 });
  const filename = `dcism-helper-${new Date().toISOString().replace(/:/g, '-')}.sqlite`;
  const target = path.join(backupDirectory, filename);

  try {
    await getDatabase().backup(target);
    const removed = removeExpiredBackups(backupDirectory, config.BACKUP_RETENTION_DAYS, Date.now());
    logger.info(
      { event: 'database.backup.completed', filename, removed },
      'Database backup completed',
    );
    return { filename, removed };
  } catch (error) {
    logger.error(
      { event: 'database.backup.failed', ...toErrorContext(error) },
      'Database backup failed',
    );
    throw error;
  }
}

export function removeExpiredBackups(
  backupDirectory: string,
  retentionDays: number,
  now: number,
): number {
  const cutoff = now - retentionDays * 86_400_000;
  let removed = 0;
  for (const entry of fs.readdirSync(backupDirectory, { withFileTypes: true })) {
    if (!entry.isFile() || !BACKUP_FILE.test(entry.name)) continue;
    const filename = path.join(backupDirectory, entry.name);
    if (fs.statSync(filename).mtimeMs >= cutoff) continue;
    fs.unlinkSync(filename);
    removed += 1;
  }
  return removed;
}
