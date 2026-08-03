import {
  ActionRowBuilder,
  type ButtonInteraction,
  ModalBuilder,
  type ModalSubmitInteraction,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { AnnouncementsRepository, CommunityRepository } from '../lib/db';
import { parseCustomId, buildCustomId } from '../interactions/customId';
import { getConfig, sanitizeDiscordText } from '../lib/config';
import { UserInputError } from '../lib/errors';
import { anonymizeUserId } from '../lib/privacy';

const announcements = new AnnouncementsRepository();
const community = new CommunityRepository();

export async function handleButtonInteraction(interaction: ButtonInteraction): Promise<void> {
  const parsed = parseCustomId(interaction.customId);
  if (parsed?.namespace !== 'announcement' || !['ask', 'feedback'].includes(parsed.action)) return;
  if (!interaction.guildId) throw new UserInputError('This action is no longer available.');
  const announcement = announcements.findById(interaction.guildId, parsed.entityId);
  if (!announcement || announcement.status !== 'approved') {
    await interaction.reply({
      content: 'That announcement is no longer available.',
      ephemeral: true,
    });
    return;
  }

  if (parsed.action === 'ask') {
    const sent = await interaction.user
      .send({
        content: `Ask me anything about **${sanitizeDiscordText(announcement.title)}**. This context expires after 24 hours.`,
        allowedMentions: { parse: [] },
      })
      .then(() => true)
      .catch(() => false);
    if (!sent) {
      await interaction.reply({
        content: 'I could not send you a DM. Check your server privacy settings and try again.',
        ephemeral: true,
      });
      return;
    }
    community.upsertDmSession(interaction.guildId, interaction.user.id, announcement.id);
    await interaction.reply({ content: 'I sent you a private message.', ephemeral: true });
    return;
  }

  const modal = new ModalBuilder()
    .setCustomId(buildCustomId('announcement', 'feedback', announcement.id))
    .setTitle('Announcement feedback');
  const messageInput = new TextInputBuilder()
    .setCustomId('message')
    .setLabel('Message')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(5)
    .setMaxLength(2_000)
    .setRequired(true);
  const anonymousInput = new TextInputBuilder()
    .setCustomId('anonymous')
    .setLabel('Anonymous? Type yes or leave blank')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(3)
    .setRequired(false);
  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(messageInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(anonymousInput),
  );
  await interaction.showModal(modal);
}

export async function handleAnnouncementFeedbackModal(
  interaction: ModalSubmitInteraction,
): Promise<void> {
  const parsed = parseCustomId(interaction.customId);
  if (parsed?.namespace !== 'announcement' || parsed.action !== 'feedback') return;
  if (!interaction.guildId) throw new UserInputError('This action is no longer available.');
  await interaction.deferReply({ ephemeral: true });
  const message = interaction.fields.getTextInputValue('message').trim();
  const anonymous =
    interaction.fields.getTextInputValue('anonymous').trim().toLowerCase() === 'yes';
  const announcement = announcements.findById(interaction.guildId, parsed.entityId);
  if (!announcement) {
    await interaction.editReply({ content: 'That announcement is no longer available.' });
    return;
  }

  community.addFeedback(
    interaction.guildId,
    announcement.id,
    anonymous ? anonymizeUserId(interaction.user.id) : interaction.user.id,
    message,
    anonymous,
  );
  const owner = await interaction.client.users.fetch(getConfig().OWNER_ID).catch(() => null);
  if (owner) {
    const attribution = anonymous ? 'Anonymous feedback' : `Feedback from ${interaction.user.tag}`;
    await owner
      .send({
        content: `${attribution} on “${sanitizeDiscordText(announcement.title)}”:\n${sanitizeDiscordText(message)}`,
        allowedMentions: { parse: [] },
      })
      .catch(() => undefined);
  }
  await interaction.editReply({ content: 'Your feedback was sent. Thank you.' });
}
