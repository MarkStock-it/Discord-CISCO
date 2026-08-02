import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  ModalSubmitInteraction,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits,
  CommandInteraction,
} from 'discord.js';
import { createAnnouncement, updateAnnouncementMessageId } from '../lib/db';
import { summarizeAnnouncement } from '../lib/gemini';
import { buildAnnouncementButtons, buildAnnouncementEmbed } from '../lib/announcementUtils';
import { isOwnerOrAuthorizedRole, sanitizeDiscordText } from '../lib/config';

export async function postAnnouncement(
  interaction: ModalSubmitInteraction | CommandInteraction,
  title: string,
  overview: string,
  pptLink: string | null,
  fbLink: string | null,
  eventTime: string | null,
  targetRoleId: string | null,
  status: string,
) {
  const summary = await summarizeAnnouncement(overview);
  const channelId = process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID || '';
  const announcementId = createAnnouncement(title, overview, summary, pptLink, fbLink, channelId, eventTime, targetRoleId, status);

  const channel = interaction.guild?.channels.cache.get(channelId) || null;
  if (!channel || !channel.isTextBased()) {
    return { announcementId, posted: false };
  }

  const content = targetRoleId ? `<@&${targetRoleId}>` : '';
  const embed = buildAnnouncementEmbed(title, summary);
  const row = buildAnnouncementButtons(announcementId, pptLink, fbLink);
  const message = await channel.send({ content, embeds: [embed], components: [row] });
  updateAnnouncementMessageId(announcementId, message.id);
  return { announcementId, posted: true, message };
}

export const data = new SlashCommandBuilder()
  .setName('announce')
  .setDescription('Create a student-facing announcement summary')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export async function execute(interaction: CommandInteraction) {
  if (!interaction.guild || !interaction.member) {
    await interaction.reply({ content: 'This command must be used in a server.', ephemeral: true });
    return;
  }

  if (!isOwnerOrAuthorizedRole(interaction)) {
    await interaction.reply({ content: 'Only the server owner or an authorized role can use this command.', ephemeral: true });
    return;
  }

  const modal = new ModalBuilder()
    .setCustomId('announce-modal')
    .setTitle('Create announcement');

  const titleInput = new TextInputBuilder()
    .setCustomId('title')
    .setLabel('Title')
    .setStyle(TextInputStyle.Short)
    .setRequired(true);

  const eventTimeInput = new TextInputBuilder()
    .setCustomId('event_time')
    .setLabel('Event time (YYYY-MM-DD HH:mm)')
    .setStyle(TextInputStyle.Short)
    .setRequired(false);

  const overviewInput = new TextInputBuilder()
    .setCustomId('overview')
    .setLabel('Overview')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true);

  const pptLinkInput = new TextInputBuilder()
    .setCustomId('ppt_link')
    .setLabel('PPT link (optional)')
    .setStyle(TextInputStyle.Short)
    .setRequired(false);

  const fbLinkInput = new TextInputBuilder()
    .setCustomId('fb_link')
    .setLabel('Facebook link (optional)')
    .setStyle(TextInputStyle.Short)
    .setRequired(false);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(overviewInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(eventTimeInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(pptLinkInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(fbLinkInput),
  );

  await interaction.showModal(modal);
}

export async function handleModalSubmit(interaction: ModalSubmitInteraction) {
  if (interaction.customId !== 'announce-modal') return;

  await interaction.deferReply({ ephemeral: true });

  try {
  const title = interaction.fields.getTextInputValue('title');
  const overview = interaction.fields.getTextInputValue('overview');
  const eventTime = interaction.fields.getTextInputValue('event_time') || null;
  const pptLink = interaction.fields.getTextInputValue('ppt_link') || null;
  const fbLink = interaction.fields.getTextInputValue('fb_link') || null;

  const requireApproval = process.env.REQUIRE_APPROVAL === 'true';
  const status = requireApproval ? 'pending' : 'approved';

  if (requireApproval) {
    const announcementId = createAnnouncement(title, overview, '', pptLink, fbLink, process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID || '', eventTime, null, status);
    const ownerId = process.env.OWNER_ID;
    if (ownerId) {
      const ownerUser = await interaction.client.users.fetch(ownerId).catch(() => null);
      if (ownerUser) {
        const summary = await summarizeAnnouncement(overview);
        const embed = buildAnnouncementEmbed(title, summary);
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`approval:approve:${announcementId}`).setLabel('✅ Approve').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`approval:reject:${announcementId}`).setLabel('✏️ Reject').setStyle(ButtonStyle.Danger),
        );
        await ownerUser.send({ embeds: [embed], components: [row] });
      }
    }
    await interaction.editReply({ content: 'Announcement submitted for approval.' });
    return;
  }

  const result = await postAnnouncement(interaction, title, overview, pptLink, fbLink, eventTime, null, 'approved');
  if (!result.posted) {
    await interaction.editReply({ content: 'Announcement saved, but the configured announcement channel could not be found.' });
  } else {
    await interaction.editReply({ content: `Announcement posted to ${sanitizeDiscordText(result.message?.channel?.toString() ?? 'the configured channel')}.` });
  }
  } catch (error) {
    console.error('Announcement submission failed:', error);
    await interaction.editReply({
      content: 'The announcement could not be submitted. Please try again in a moment.',
    }).catch(() => null);
  }
}
