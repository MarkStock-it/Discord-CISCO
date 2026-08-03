import {
  ActionRowBuilder,
  type ChatInputCommandInteraction,
  ModalBuilder,
  type ModalSubmitInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { AdministrationRepository, AnnouncementsRepository } from '../lib/db';
import { buildCustomId } from '../interactions/customId';
import { parseCustomId } from '../interactions/customId';
import { UserInputError } from '../lib/errors';
import { summarizeAnnouncement } from '../lib/gemini';
import { buildAnnouncementButtons, buildAnnouncementEmbed } from '../lib/announcementUtils';
import { formatAnnouncementLinks, parseAnnouncementLinks } from '../lib/announcementLinks';
import type { BotCommand } from './types';

const announcements = new AnnouncementsRepository();
const administration = new AdministrationRepository();

export const data = new SlashCommandBuilder()
  .setName('edit')
  .setDescription('Edit an existing announcement')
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
  cooldownSeconds: 5,
};

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const guildId = interaction.guildId!;
  const id = interaction.options.getInteger('announcement_id', true);
  const announcement = announcements.findById(guildId, id);
  if (!announcement) {
    await interaction.reply({ content: 'Announcement not found in this server.', ephemeral: true });
    return;
  }

  const modal = new ModalBuilder()
    .setCustomId(buildCustomId('announcement', 'edit', id))
    .setTitle('Edit announcement');
  const titleInput = new TextInputBuilder()
    .setCustomId('title')
    .setLabel('Title')
    .setStyle(TextInputStyle.Short)
    .setMinLength(3)
    .setMaxLength(200)
    .setRequired(true)
    .setValue(announcement.title.slice(0, 200));
  const overviewInput = new TextInputBuilder()
    .setCustomId('overview')
    .setLabel('Overview')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(10)
    .setMaxLength(4_000)
    .setRequired(true)
    .setValue(announcement.raw_overview.slice(0, 4_000));
  const linksInput = new TextInputBuilder()
    .setCustomId('links')
    .setLabel('Links: one “Label | URL” per line')
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(4_000)
    .setRequired(false)
    .setValue(formatAnnouncementLinks(announcement.links).slice(0, 4_000));
  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(overviewInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(linksInput),
  );
  await interaction.showModal(modal);
}

export async function handleModalSubmit(interaction: ModalSubmitInteraction): Promise<void> {
  const parsed = parseCustomId(interaction.customId);
  if (parsed?.namespace !== 'announcement' || parsed.action !== 'edit') return;
  if (!interaction.guildId) throw new UserInputError('This form must be submitted in a server.');
  await interaction.deferReply({ ephemeral: true });

  const announcement = announcements.findById(interaction.guildId, parsed.entityId);
  if (!announcement) {
    await interaction.editReply({ content: 'Announcement not found in this server.' });
    return;
  }
  const title = interaction.fields.getTextInputValue('title').trim();
  const overview = interaction.fields.getTextInputValue('overview').trim();
  const links = parseAnnouncementLinks(interaction.fields.getTextInputValue('links'));
  const summary =
    overview === announcement.raw_overview
      ? announcement.summary
      : await summarizeAnnouncement(overview);

  announcements.updateDetails(interaction.guildId, parsed.entityId, {
    title,
    rawOverview: overview,
    summary,
    links,
    eventTime: announcement.event_time,
    targetRoleId: announcement.target_role_id,
  });

  const channel = await interaction.client.channels
    .fetch(announcement.channel_id)
    .catch(() => null);
  if (channel?.isTextBased() && 'messages' in channel && announcement.message_id) {
    const message = await channel.messages.fetch(announcement.message_id).catch(() => null);
    if (message) {
      await message.edit({
        embeds: [buildAnnouncementEmbed(title, summary, links)],
        components: buildAnnouncementButtons(parsed.entityId, links),
        allowedMentions: { parse: [] },
      });
    }
  }

  administration.addAudit({
    guildId: interaction.guildId,
    actorUserId: interaction.user.id,
    action: 'announcement.edited',
    entityType: 'announcement',
    entityId: String(parsed.entityId),
  });
  await interaction.editReply({ content: `Announcement #${parsed.entityId} was updated.` });
}
