import {
  ActionRowBuilder,
  ChatInputCommandInteraction,
  ModalBuilder,
  ModalSubmitInteraction,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { addFeedback } from '../lib/db';

export const data = new SlashCommandBuilder()
  .setName('feedback')
  .setDescription('Send feedback to the team');

export async function execute(interaction: ChatInputCommandInteraction) {
  const modal = new ModalBuilder()
    .setCustomId('feedback-modal')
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

export async function handleModalSubmit(interaction: ModalSubmitInteraction) {
  if (interaction.customId !== 'feedback-modal') return;

  await interaction.deferReply({ ephemeral: true });

  const message = interaction.fields.getTextInputValue('message');
  const anonymous = interaction.fields.getTextInputValue('anonymous').trim().toLowerCase() === 'yes';
  addFeedback(null, interaction.user.id, message, anonymous);

  const ownerId = process.env.OWNER_ID;
  if (ownerId) {
    const ownerUser = await interaction.client.users.fetch(ownerId).catch(() => null);
    if (ownerUser) {
      if (anonymous) {
        await ownerUser.send(`Anonymous feedback: ${message}`);
      } else {
        await ownerUser.send(`Feedback from ${interaction.user.tag}: ${message}`);
      }
    }
  }

  await interaction.editReply({ content: 'Sent to the team, thanks!' });
}
