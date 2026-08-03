import cron from 'node-cron';
import { createDatabaseBackup } from '../database/backup';
import { getConfig } from '../lib/config';
import { jobManager } from './jobManager';

export function scheduleBackup(): void {
  const config = getConfig();
  if (!config.BACKUPS_ENABLED) return;
  const task = cron.schedule(
    '0 3 * * *',
    () => {
      void jobManager.runExclusive('database-backup', async () => {
        await createDatabaseBackup();
      });
    },
    { timezone: config.TZ },
  );
  jobManager.registerCron('database-backup', task);
}
