import {
  ActionRowBuilder,
  ChatInputCommandInteraction,
  ModalBuilder,
  ModalSubmitInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { getAnnouncementById, updateAnnouncementDetails } from '../lib/db';
import { summarizeAnnouncement } from '../lib/gemini';
import { buildAnnouncementEmbed } from '../lib/announcementUtils';
import { isOwnerOrAuthorizedRole } from '../lib/config';

export const data = new SlashCommandBuilder()
  .setName('edit')
  .setDescription('Edit an existing announcement')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addIntegerOption((option) => option.setName('announcement_id').setDescription('Announcement ID').setRequired(true));

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.guild || !interaction.member) {
    await interaction.reply({ content: 'This command must be used in a server.', ephemeral: true });
    return;
  }

  if (!isOwnerOrAuthorizedRole(interaction)) {
    await interaction.reply({ content: 'Only the server owner or an authorized role can use this command.', ephemeral: true });
    return;
  }

  const id = interaction.options.getInteger('announcement_id', true);
  const announcement = getAnnouncementById(id);
  if (!announcement || announcement.channel_id !== interaction.channelId) {
    await interaction.reply({ content: 'That announcement does not belong to this guild or channel.', ephemeral: true });
    return;
  }

  const modal = new ModalBuilder().setCustomId(`edit-modal:${id}`).setTitle('Edit announcement');

  const titleInput = new TextInputBuilder().setCustomId('title').setLabel('Title').setStyle(TextInputStyle.Short).setRequired(true).setValue(announcement.title);
  const overviewInput = new TextInputBuilder().setCustomId('overview').setLabel('Overview').setStyle(TextInputStyle.Paragraph).setRequired(true).setValue(announcement.raw_overview);
  const pptInput = new TextInputBuilder().setCustomId('ppt_link').setLabel('PPT link').setStyle(TextInputStyle.Short).setRequired(false).setValue(announcement.ppt_link || '');
  const fbInput = new TextInputBuilder().setCustomId('fb_link').setLabel('Facebook link').setStyle(TextInputStyle.Short).setRequired(false).setValue(announcement.fb_link || '');

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(overviewInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(pptInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(fbInput),
  );

  await interaction.showModal(modal);
}

export async function handleModalSubmit(interaction: ModalSubmitInteraction) {
  if (!interaction.customId.startsWith('edit-modal:')) return;
  await interaction.deferReply({ ephemeral: true });

  const id = Number(interaction.customId.split(':')[1]);
  const title = interaction.fields.getTextInputValue('title');
  const overview = interaction.fields.getTextInputValue('overview');
  const pptLink = interaction.fields.getTextInputValue('ppt_link') || null;
  const fbLink = interaction.fields.getTextInputValue('fb_link') || null;
  const summary = await summarizeAnnouncement(overview);

  updateAnnouncementDetails(id, title, overview, summary, pptLink, fbLink, null, null);

  const announcement = getAnnouncementById(id);
  if (!announcement) {
    await interaction.editReply({ content: 'Announcement not found.' });
    return;
  }

  const channel = interaction.guild?.channels.cache.get(announcement.channel_id) || null;
  if (channel?.isTextBased()) {
    const message = await channel.messages.fetch(announcement.message_id).catch(() => null);
    if (message) {
      const embed = buildAnnouncementEmbed(title, summary);
      await message.edit({ embeds: [embed] });
    }
  }

  await interaction.editReply({ content: 'Announcement updated.' });
}
