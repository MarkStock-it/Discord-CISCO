import { DateTime } from 'luxon';
import type { Client } from 'discord.js';
import cron from 'node-cron';
import { AdministrationRepository, AnnouncementsRepository, CommunityRepository } from '../lib/db';
import { getConfig } from '../lib/config';
import { jobManager } from './jobManager';

const administration = new AdministrationRepository();
const announcements = new AnnouncementsRepository();
const community = new CommunityRepository();

export function startDigestJob(client: Client, guildId: string): void {
  const timezone = administration.getGuildSettings(guildId)?.timezone ?? getConfig().TZ;
  const task = cron.schedule(
    '0 8 * * 1',
    () => {
      void jobManager.runExclusive(`digest:${guildId}`, async () => {
        const end = DateTime.utc();
        const records = announcements.forDigest(
          guildId,
          end.minus({ days: 7 }).toISO(),
          end.toISO(),
        );
        if (!records.length) return;
        const body = records
          .slice(0, 20)
          .map((item) => `• ${item.title}: ${item.summary}`)
          .join('\n')
          .slice(0, 1_900);
        for (const subscriber of community.getDigestSubscribers(guildId)) {
          const user = await client.users.fetch(subscriber.user_id).catch(() => null);
          if (user) {
            await user
              .send({ content: `Your weekly digest:\n${body}`, allowedMentions: { parse: [] } })
              .catch(() => undefined);
          }
        }
      });
    },
    { timezone },
  );
  jobManager.registerCron(`digest:${guildId}`, task);
}
