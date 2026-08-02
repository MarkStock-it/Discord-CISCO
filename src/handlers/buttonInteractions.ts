import {
  ActionRowBuilder,
  ButtonInteraction,
  ModalBuilder,
  ModalSubmitInteraction,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { upsertDmSession, addFeedback, getAnnouncementById } from '../lib/db';
import { sanitizeDiscordText } from '../lib/config';

export async function handleButtonInteraction(interaction: ButtonInteraction) {
  if (interaction.customId.startsWith('ask:')) {
    const announcementId = Number(interaction.customId.split(':')[1]);
    const announcement = getAnnouncementById(announcementId);

    if (!announcement) {
      await interaction.reply({ content: 'That announcement no longer exists.', ephemeral: true });
      return;
    }

    await interaction.reply({ content: 'Check your DMs!', ephemeral: true });
    await interaction.user.send(`Hey! Ask me anything about **${sanitizeDiscordText(announcement.title)}**.`);
    upsertDmSession(interaction.user.id, announcement.id);
    return;
  }

  if (interaction.customId.startsWith('feedback:')) {
    const announcementId = Number(interaction.customId.split(':')[1]);
    const announcement = getAnnouncementById(announcementId);

    if (!announcement) {
      await interaction.reply({ content: 'That announcement no longer exists.', ephemeral: true });
      return;
    }

    const modal = new ModalBuilder()
      .setCustomId(`feedback-announcement:${announcementId}`)
      .setTitle('Send feedback');

    const messageInput = new TextInputBuilder()
      .setCustomId('message')
      .setLabel('Message')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true);

    const anonymousInput = new TextInputBuilder()
      .setCustomId('anonymous')
      .setLabel('Anonymous (yes or blank)')
      .setStyle(TextInputStyle.Short)
      .setRequired(false);

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(messageInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(anonymousInput),
    );
    await interaction.showModal(modal);
  }
}

export async function handleAnnouncementFeedbackModal(interaction: ModalSubmitInteraction) {
  if (!interaction.customId.startsWith('feedback-announcement:')) return;

  await interaction.deferReply({ ephemeral: true });
  const announcementId = Number(interaction.customId.split(':')[1]);
  const message = interaction.fields.getTextInputValue('message');
  const anonymous = interaction.fields.getTextInputValue('anonymous').trim().toLowerCase() === 'yes';
  const announcement = getAnnouncementById(announcementId);

  if (!announcement) {
    await interaction.editReply({ content: 'That announcement no longer exists.' });
    return;
  }

  addFeedback(announcementId, interaction.user.id, message, anonymous);
  const ownerId = process.env.OWNER_ID;
  if (ownerId) {
    const ownerUser = await interaction.client.users.fetch(ownerId).catch(() => null);
    if (ownerUser) {
      if (anonymous) {
        await ownerUser.send(`Anonymous feedback on '${sanitizeDiscordText(announcement.title)}': ${sanitizeDiscordText(message)}`);
      } else {
        await ownerUser.send(`Feedback on '${sanitizeDiscordText(announcement.title)}' from ${interaction.user.tag}: ${sanitizeDiscordText(message)}`);
      }
    }
  }

  await interaction.editReply({ content: 'Sent to the team, thanks!' });
}
