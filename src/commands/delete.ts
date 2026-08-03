import { ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { AdministrationRepository, AnnouncementsRepository } from '../lib/db';
import type { BotCommand } from './types';

const announcements = new AnnouncementsRepository();
const administration = new AdministrationRepository();

export const data = new SlashCommandBuilder()
  .setName('delete')
  .setDescription('Delete an announcement')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addIntegerOption((option) =>
    option
      .setName('announcement_id')
      .setDescription('Announcement ID')
      .setMinValue(1)
      .setRequired(true),
  )
  .addBooleanOption((option) =>
    option
      .setName('confirm')
      .setDescription('Confirm permanent deletion of this announcement')
      .setRequired(true),
  );

export const command: BotCommand = {
  data,
  execute,
  adminOnly: true,
  guildOnly: true,
  cooldownSeconds: 5,
};

export async function execute(interaction: ChatInputCommandInteraction) {
  const guildId = interaction.guildId!;
  if (!interaction.options.getBoolean('confirm', true)) {
    await interaction.reply({
      content: 'Deletion cancelled. No records were changed.',
      ephemeral: true,
    });
    return;
  }

  const id = interaction.options.getInteger('announcement_id', true);
  const announcement = announcements.findById(guildId, id);
  if (!announcement) {
    await interaction.reply({ content: 'Announcement not found.', ephemeral: true });
    return;
  }

  const channel = interaction.guild!.channels.cache.get(announcement.channel_id) || null;
  if (channel?.isTextBased()) {
    await channel.messages.delete(announcement.message_id).catch(() => undefined);
  }

  announcements.delete(guildId, id);
  administration.addAudit({
    guildId,
    actorUserId: interaction.user.id,
    action: 'announcement.deleted',
    entityType: 'announcement',
    entityId: String(id),
  });
  await interaction.reply({ content: `Deleted announcement #${id}.`, ephemeral: true });
}
