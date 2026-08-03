import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { ChallengesRepository } from '../lib/db';
import type { BotCommand } from './types';

const challenges = new ChallengesRepository();

export const data = new SlashCommandBuilder()
  .setName('myscore')
  .setDescription('Check your current points and rank');

export const command: BotCommand = { data, execute, guildOnly: true, cooldownSeconds: 3 };

export async function execute(interaction: ChatInputCommandInteraction) {
  const score = challenges.getScore(interaction.guildId!, interaction.user.id);
  if (!score) {
    await interaction.reply({
      content: "No score yet — solve today's challenge to get on the board!",
      ephemeral: true,
    });
    return;
  }

  const board = challenges.leaderboard(interaction.guildId!, 1_000);
  const rank = board.findIndex((row) => row.user_id === interaction.user.id) + 1;

  await interaction.reply({
    content: `You're rank **#${rank}** with **${score.points} pts**${score.streak > 1 ? ` and a 🔥${score.streak}-day streak` : ''}.`,
    ephemeral: true,
  });
}
