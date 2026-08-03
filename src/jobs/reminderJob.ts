import { DateTime } from 'luxon';
import type { Client } from 'discord.js';
import { AnnouncementsRepository, CommunityRepository } from '../lib/db';
import { jobManager } from './jobManager';

const announcements = new AnnouncementsRepository();
const community = new CommunityRepository();

export function startReminderJob(client: Client): void {
  const run = (): void => {
    void jobManager.runExclusive('announcement-reminders', async () => {
      const now = DateTime.utc();
      const records = announcements.dueForReminder(now.toISO(), now.plus({ hours: 2 }).toISO());
      for (const announcement of records) {
        const recipients = community.getRsvps(announcement.guild_id, announcement.id);
        for (const recipient of recipients) {
          const user = await client.users.fetch(recipient.user_id).catch(() => null);
          if (user) {
            const epoch = Math.floor(DateTime.fromISO(announcement.event_time!).toSeconds());
            await user
              .send({
                content: `Reminder: **${announcement.title}** starts <t:${epoch}:R> (<t:${epoch}:F>).`,
                allowedMentions: { parse: [] },
              })
              .catch(() => undefined);
          }
        }
        announcements.markReminderSent(announcement.guild_id, announcement.id);
      }
    });
  };
  run();
  jobManager.registerInterval('announcement-reminders', setInterval(run, 5 * 60 * 1_000));
}
