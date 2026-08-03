import { ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { AnnouncementsRepository, CommunityRepository } from '../lib/db';
import type { BotCommand } from './types';

const announcements = new AnnouncementsRepository();
const community = new CommunityRepository();

export const data = new SlashCommandBuilder()
  .setName('rsvps')
  .setDescription('List RSVP responses for an announcement')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addIntegerOption((option) =>
    option
      .setName('announcement_id')
      .setDescription('Announcement ID')
      .setMinValue(1)
      .setRequired(true),
  );

export const command: BotCommand = {
  data,
  execute,
  adminOnly: true,
  guildOnly: true,
  cooldownSeconds: 3,
};

export async function execute(interaction: ChatInputCommandInteraction) {
  const id = interaction.options.getInteger('announcement_id', true);
  const announcement = announcements.findById(interaction.guildId!, id);
  if (!announcement) {
    await interaction.reply({ content: 'Announcement not found.', ephemeral: true });
    return;
  }

  const rsvps = community.getRsvps(interaction.guildId!, id);
  if (rsvps.length === 0) {
    await interaction.reply({ content: 'No RSVPs yet.', ephemeral: true });
    return;
  }

  const names = rsvps.map((item) => `<@${item.user_id}>`).join(', ');
  await interaction.reply({
    content: `RSVP count: ${rsvps.length}\n${names.slice(0, 1_800)}`,
    ephemeral: true,
    allowedMentions: { users: rsvps.slice(0, 100).map((item) => item.user_id), roles: [] },
  });
}
