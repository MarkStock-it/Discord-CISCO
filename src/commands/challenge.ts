import { ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { isOwnerOrAuthorizedRole } from '../lib/config';
import { postDailyChallenge } from '../jobs/dailyChallengeJob';

export const data = new SlashCommandBuilder()
  .setName('challenge')
  .setDescription('Post a coding challenge now')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.guild) {
    await interaction.reply({ content: 'This command must be used in a server.', ephemeral: true });
    return;
  }

  if (!isOwnerOrAuthorizedRole(interaction)) {
    await interaction.reply({
      content: 'Only the server owner or an authorized role can use this command.',
      ephemeral: true,
    });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  const result = await postDailyChallenge(interaction.client);
  if (!result.posted) {
    await interaction.editReply({ content: result.reason });
    return;
  }

  await interaction.editReply({
    content: `Challenge posted to ${result.channel.toString()}.`,
  });
}
