import { ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { deleteAnnouncement, getAnnouncementById } from '../lib/db';
import { isOwnerOrAuthorizedRole } from '../lib/config';

export const data = new SlashCommandBuilder()
  .setName('delete')
  .setDescription('Delete an announcement')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addIntegerOption((option) => option.setName('announcement_id').setDescription('Announcement ID').setRequired(true));

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.guild) {
    await interaction.reply({ content: 'This command must be used in a server.', ephemeral: true });
    return;
  }

  if (!isOwnerOrAuthorizedRole(interaction)) {
    await interaction.reply({ content: 'Only the server owner or an authorized role can use this command.', ephemeral: true });
    return;
  }

  const id = interaction.options.getInteger('announcement_id', true);
  const announcement = getAnnouncementById(id);
  if (!announcement) {
    await interaction.reply({ content: 'Announcement not found.', ephemeral: true });
    return;
  }

  if (announcement.channel_id !== interaction.channelId) {
    await interaction.reply({ content: 'That announcement does not belong to this guild or channel.', ephemeral: true });
    return;
  }

  const channel = interaction.guild.channels.cache.get(announcement.channel_id) || null;
  if (channel?.isTextBased()) {
    await channel.messages.delete(announcement.message_id).catch(() => undefined);
  }

  deleteAnnouncement(id);
  await interaction.reply({ content: `Deleted announcement #${id}.`, ephemeral: true });
}
