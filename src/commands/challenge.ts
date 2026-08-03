import { ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { postDailyChallenge } from '../jobs/dailyChallengeJob';
import type { BotCommand } from './types';

export const data = new SlashCommandBuilder()
  .setName('challenge')
  .setDescription('Post a coding challenge now')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export const command: BotCommand = {
  data,
  execute,
  adminOnly: true,
  guildOnly: true,
  cooldownSeconds: 30,
};

export async function execute(interaction: ChatInputCommandInteraction) {
  await interaction.deferReply({ ephemeral: true });

  const result = await postDailyChallenge(interaction.client, interaction.guildId!);
  if (!result.posted) {
    await interaction.editReply({ content: result.reason });
    return;
  }

  await interaction.editReply({
    content: `Challenge posted to ${result.channel.toString()}.`,
  });
}
