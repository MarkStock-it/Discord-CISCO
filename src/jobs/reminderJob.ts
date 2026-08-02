import { Client } from 'discord.js';
import { getAnnouncementsForReminder, getRsvpsForAnnouncement, markReminderSent } from '../lib/db';

export function startReminderJob(client: Client) {
  setInterval(async () => {
    const announcements = getAnnouncementsForReminder();
    for (const announcement of announcements) {
      const rsvps = getRsvpsForAnnouncement(announcement.id);
      for (const rsvp of rsvps) {
        const user = await client.users.fetch(rsvp.user_id).catch(() => null);
        if (user) {
          await user.send(`Reminder: **${announcement.title}** is coming up at ${announcement.event_time}`);
        }
      }
      markReminderSent(announcement.id);
    }
  }, 5 * 60 * 1000);
}
