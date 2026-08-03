import { ActionRowBuilder, ButtonBuilder, ButtonStyle, type ButtonInteraction } from 'discord.js';
import { publishStoredAnnouncement } from '../commands/announce';
import { AdministrationRepository, AnnouncementsRepository } from '../lib/db';
import { getConfig } from '../lib/config';
import { PermissionError } from '../lib/errors';
import { parseCustomId } from '../interactions/customId';

const announcements = new AnnouncementsRepository();
const administration = new AdministrationRepository();

export async function handleApprovalButton(interaction: ButtonInteraction): Promise<void> {
  const parsed = parseCustomId(interaction.customId);
  if (
    parsed?.namespace !== 'announcement' ||
    (parsed.action !== 'approve' && parsed.action !== 'reject')
  ) {
    return;
  }
  if (interaction.user.id !== getConfig().OWNER_ID) {
    throw new PermissionError('Only the configured bot owner can approve this request.');
  }

  const announcement = announcements.findByIdForOwnerApproval(parsed.entityId);
  if (!announcement) {
    await interaction.reply({
      content: 'This request was already handled or no longer exists.',
      ephemeral: true,
    });
    return;
  }
  await interaction.deferReply({ ephemeral: true });

  if (parsed.action === 'approve') {
    if (!(await publishStoredAnnouncement(interaction.client, announcement))) {
      await interaction.editReply({
        content: 'The announcement channel could not be reached. The request remains pending.',
      });
      return;
    }
    announcements.updateStatus(announcement.guild_id, announcement.id, 'approved');
  } else {
    announcements.updateStatus(announcement.guild_id, announcement.id, 'rejected');
  }

  administration.addAudit({
    guildId: announcement.guild_id,
    actorUserId: interaction.user.id,
    action: `announcement.${parsed.action}d`,
    entityType: 'announcement',
    entityId: String(announcement.id),
  });
  if (interaction.message.editable) {
    const disabled = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`handled:${announcement.id}:approve`)
        .setLabel(parsed.action === 'approve' ? 'Approved' : 'Approve')
        .setStyle(ButtonStyle.Success)
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId(`handled:${announcement.id}:reject`)
        .setLabel(parsed.action === 'reject' ? 'Rejected' : 'Reject')
        .setStyle(ButtonStyle.Danger)
        .setDisabled(true),
    );
    await interaction.message.edit({ components: [disabled] }).catch(() => undefined);
  }
  await interaction.editReply({
    content:
      parsed.action === 'approve'
        ? 'Announcement approved and published.'
        : 'Announcement rejected. Nothing was published.',
  });
}
