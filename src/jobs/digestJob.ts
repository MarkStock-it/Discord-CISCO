import { Client } from 'discord.js';
import cron from 'node-cron';
import { getDigestSubscribers, getAnnouncementsForDigest } from '../lib/db';

export function startDigestJob(client: Client) {
  cron.schedule('0 8 * * 1', async () => {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);
    const endDate = new Date();
    const announcements = getAnnouncementsForDigest(startDate.toISOString(), endDate.toISOString());

    if (announcements.length === 0) {
      return;
    }

    const subscribers = getDigestSubscribers();
    for (const subscriber of subscribers) {
      const user = await client.users.fetch(subscriber.user_id).catch(() => null);
      if (!user) continue;

      const lines = announcements.map((item) => `- ${item.title}: ${item.summary}`).join('\n');
      await user.send(`Weekly digest:\n${lines}`);
    }
  });
}
