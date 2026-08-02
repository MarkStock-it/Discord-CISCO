import { ButtonInteraction } from 'discord.js';
import { getAnnouncementById, updateAnnouncementStatus } from '../lib/db';

export async function handleApprovalButton(interaction: ButtonInteraction) {
  if (!interaction.customId.startsWith('approval:')) return;
  const [, action, announcementId] = interaction.customId.split(':');
  const id = Number(announcementId);
  const announcement = getAnnouncementById(id);
  if (!announcement) {
    await interaction.reply({ content: 'This announcement no longer exists.', ephemeral: true });
    return;
  }

  if (action === 'approve') {
    updateAnnouncementStatus(id, 'approved');
    await interaction.reply({ content: 'Announcement approved.', ephemeral: true });
    return;
  }

  updateAnnouncementStatus(id, 'rejected');
  await interaction.reply({ content: 'Announcement rejected.', ephemeral: true });
}
