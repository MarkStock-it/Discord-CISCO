import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import cron from 'node-cron';
import { archiveAndResetMonth } from '../lib/db';

export async function runMonthlyReset(client: Client) {
  const top3 = archiveAndResetMonth();
  const channelId = process.env.CHALLENGE_CHANNEL_ID;
  if (!channelId) return;

  const channel = (await client.channels.fetch(channelId).catch(() => null)) as TextChannel | null;
  if (!channel || top3.length === 0) return;

  const medals = ['🥇', '🥈', '🥉'];
  const lines = top3.map((row, index) => `${medals[index] ?? '🏅'} <@${row.user_id}> — ${row.points} pts`);

  const embed = new EmbedBuilder()
    .setTitle("🏆 Last Month's Top Performers")
    .setDescription(lines.join('\n'))
    .setFooter({ text: 'Scores have reset — new month, fresh leaderboard!' })
    .setTimestamp();

  await channel.send({ embeds: [embed] });
}

export function scheduleMonthlyReset(client: Client) {
  cron.schedule('5 0 1 * *', () => {
    void runMonthlyReset(client);
  });
}
