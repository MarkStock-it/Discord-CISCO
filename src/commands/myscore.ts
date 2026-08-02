import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { getLeaderboard, getScore } from '../lib/db';

export const data = new SlashCommandBuilder()
  .setName('myscore')
  .setDescription('Check your current points and rank');

export async function execute(interaction: ChatInputCommandInteraction) {
  const score = getScore(interaction.user.id);
  if (!score) {
    await interaction.reply({ content: "No score yet — solve today's challenge to get on the board!", ephemeral: true });
    return;
  }

  const board = getLeaderboard(1000);
  const rank = board.findIndex((row) => row.user_id === interaction.user.id) + 1;

  await interaction.reply({
    content: `You're rank **#${rank}** with **${score.points} pts**${score.streak > 1 ? ` and a 🔥${score.streak}-day streak` : ''}.`,
    ephemeral: true,
  });
}
