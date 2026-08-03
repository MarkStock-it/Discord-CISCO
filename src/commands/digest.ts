import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { CommunityRepository } from '../lib/db';
import type { BotCommand } from './types';

const community = new CommunityRepository();

export const data = new SlashCommandBuilder()
  .setName('digest')
  .setDescription('Subscribe or unsubscribe from weekly digests')
  .addSubcommand((subcommand) =>
    subcommand.setName('subscribe').setDescription('Subscribe to weekly digests'),
  )
  .addSubcommand((subcommand) =>
    subcommand.setName('unsubscribe').setDescription('Unsubscribe from weekly digests'),
  );

export const command: BotCommand = {
  data,
  execute,
  guildOnly: true,
  cooldownSeconds: 3,
};

export async function execute(interaction: ChatInputCommandInteraction) {
  const subcommand = interaction.options.getSubcommand();
  community.setDigestSubscription(
    interaction.guildId!,
    interaction.user.id,
    subcommand === 'subscribe',
  );
  if (subcommand === 'subscribe') {
    await interaction.reply({
      content: 'You are now subscribed to weekly digests.',
      ephemeral: true,
    });
    return;
  }
  await interaction.reply({
    content: 'You have unsubscribed from weekly digests.',
    ephemeral: true,
  });
}
