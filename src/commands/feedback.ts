import {
  ActionRowBuilder,
  ChatInputCommandInteraction,
  ModalBuilder,
  ModalSubmitInteraction,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { CommunityRepository } from '../lib/db';
import type { BotCommand } from './types';
import { anonymizeUserId } from '../lib/privacy';
import { getConfig } from '../lib/config';

const community = new CommunityRepository();

export const data = new SlashCommandBuilder()
  .setName('feedback')
  .setDescription('Send feedback to the team');

export const command: BotCommand = {
  data,
  execute,
  guildOnly: true,
  cooldownSeconds: 30,
};

export async function execute(interaction: ChatInputCommandInteraction) {
  const modal = new ModalBuilder().setCustomId('feedback-modal').setTitle('Send feedback');

  const messageInput = new TextInputBuilder()
    .setCustomId('message')
    .setLabel('Message')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(5)
    .setMaxLength(2_000)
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
  const anonymous =
    interaction.fields.getTextInputValue('anonymous').trim().toLowerCase() === 'yes';
  if (!interaction.guildId) return;
  community.addFeedback(
    interaction.guildId,
    null,
    anonymous ? anonymizeUserId(interaction.user.id) : interaction.user.id,
    message,
    anonymous,
  );

  const ownerId = getConfig().OWNER_ID;
  if (ownerId) {
    const ownerUser = await interaction.client.users.fetch(ownerId).catch(() => null);
    if (ownerUser) {
      if (anonymous) {
        await ownerUser.send({
          content: `Anonymous feedback: ${message}`,
          allowedMentions: { parse: [] },
        });
      } else {
        await ownerUser.send({
          content: `Feedback from ${interaction.user.tag}: ${message}`,
          allowedMentions: { parse: [] },
        });
      }
    }
  }

  await interaction.editReply({ content: 'Sent to the team, thanks!' });
}
