import { DateTime } from 'luxon';
import type { Client } from 'discord.js';
import { EmbedBuilder } from 'discord.js';
import cron from 'node-cron';
import { AdministrationRepository, ChallengesRepository } from '../lib/db';
import { getConfig } from '../lib/config';
import { jobManager } from './jobManager';

const challenges = new ChallengesRepository();
const administration = new AdministrationRepository();

export async function runMonthlyReset(client: Client, guildId: string): Promise<void> {
  const settings = administration.getGuildSettings(guildId);
  const timezone = settings?.timezone ?? getConfig().TZ;
  const previousMonth = DateTime.now().setZone(timezone).minus({ months: 1 }).toFormat('yyyy-MM');
  const top3 = challenges.archiveAndReset(guildId, previousMonth);
  const channelId = settings?.challenge_channel_id ?? getConfig().CHALLENGE_CHANNEL_ID;
  if (!channelId || !top3.length) return;
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel?.isSendable()) return;
  const medals = ['🥇', '🥈', '🥉'];
  const lines = top3.map(
    (row, index) => `${medals[index] ?? '🏅'} <@${row.user_id}> — ${row.points} points`,
  );
  await channel.send({
    embeds: [
      new EmbedBuilder()
        .setTitle(`Top performers for ${previousMonth}`)
        .setDescription(lines.join('\n'))
        .setFooter({ text: 'A new monthly season has started.' })
        .setTimestamp(),
    ],
    allowedMentions: { users: top3.map((row) => row.user_id), roles: [] },
  });
}

export function scheduleMonthlyReset(client: Client, guildId: string): void {
  const timezone = administration.getGuildSettings(guildId)?.timezone ?? getConfig().TZ;
  const task = cron.schedule(
    '5 0 1 * *',
    () => {
      void jobManager.runExclusive(`monthly-reset:${guildId}`, () =>
        runMonthlyReset(client, guildId),
      );
    },
    { timezone },
  );
  jobManager.registerCron(`monthly-reset:${guildId}`, task);
}
