import { ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { ChallengesRepository } from '../lib/db';
import type { BotCommand } from './types';

const challenges = new ChallengesRepository();

export const data = new SlashCommandBuilder()
  .setName('leaderboard')
  .setDescription("Show this month's top scorers");

export const command: BotCommand = { data, execute, guildOnly: true, cooldownSeconds: 5 };

export async function execute(interaction: ChatInputCommandInteraction) {
  const top = challenges.leaderboard(interaction.guildId!, 10);
  if (top.length === 0) {
    await interaction.reply({
      content: "No scores yet this month — solve today's challenge!",
      ephemeral: true,
    });
    return;
  }

  const medals = ['🥇', '🥈', '🥉'];
  const lines = top.map(
    (row, index) =>
      `${medals[index] ?? `${index + 1}.`} <@${row.user_id}> — ${row.points} pts${row.streak > 1 ? ` (🔥${row.streak})` : ''}`,
  );

  const embed = new EmbedBuilder()
    .setTitle('📊 Monthly Leaderboard')
    .setDescription(lines.join('\n'))
    .setTimestamp();

  await interaction.reply({
    embeds: [embed],
    allowedMentions: { users: top.map((row) => row.user_id), roles: [] },
  });
}
