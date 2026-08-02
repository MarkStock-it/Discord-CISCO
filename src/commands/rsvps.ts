import { ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getAnnouncementById, getRsvpsForAnnouncement } from '../lib/db';
import { isOwnerOrAuthorizedRole } from '../lib/config';

export const data = new SlashCommandBuilder()
  .setName('rsvps')
  .setDescription('List RSVP responses for an announcement')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addIntegerOption((option) => option.setName('announcement_id').setDescription('Announcement ID').setRequired(true));

export async function execute(interaction: ChatInputCommandInteraction) {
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

  const rsvps = getRsvpsForAnnouncement(id);
  if (rsvps.length === 0) {
    await interaction.reply({ content: 'No RSVPs yet.', ephemeral: true });
    return;
  }

  const names = rsvps.map((item) => `<@${item.user_id}>`).join(', ');
  await interaction.reply({ content: `RSVP count: ${rsvps.length}\n${names}`, ephemeral: true });
}
