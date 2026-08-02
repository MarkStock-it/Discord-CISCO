import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { toggleDigestSubscription } from '../lib/db';

export const data = new SlashCommandBuilder()
  .setName('digest')
  .setDescription('Subscribe or unsubscribe from weekly digests')
  .addSubcommand((subcommand) => subcommand.setName('subscribe').setDescription('Subscribe to weekly digests'))
  .addSubcommand((subcommand) => subcommand.setName('unsubscribe').setDescription('Unsubscribe from weekly digests'));

export async function execute(interaction: ChatInputCommandInteraction) {
  const subcommand = interaction.options.getSubcommand();
  toggleDigestSubscription(interaction.user.id);
  if (subcommand === 'subscribe') {
    await interaction.reply({ content: 'You are now subscribed to weekly digests.', ephemeral: true });
    return;
  }
  await interaction.reply({ content: 'You have unsubscribed from weekly digests.', ephemeral: true });
}
