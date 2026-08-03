import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { AnnouncementsRepository } from '../lib/db';
import type { BotCommand } from './types';

const announcements = new AnnouncementsRepository();

export const data = new SlashCommandBuilder()
  .setName('find')
  .setDescription('Search announcements')
  .addStringOption((option) =>
    option
      .setName('query')
      .setDescription('Search text')
      .setMinLength(2)
      .setMaxLength(100)
      .setRequired(true),
  );

export const command: BotCommand = { data, execute, guildOnly: true, cooldownSeconds: 3 };

export async function execute(interaction: ChatInputCommandInteraction) {
  const query = interaction.options.getString('query', true);
  const results = announcements.search(interaction.guildId!, query);

  if (results.length === 0) {
    await interaction.reply({ content: 'No matching announcements found.', ephemeral: true });
    return;
  }

  const lines = results.map((item) => {
    const snippet = item.summary.length > 80 ? `${item.summary.slice(0, 80)}...` : item.summary;
    return `- ${item.title} — ${snippet} ([jump](https://discord.com/channels/${interaction.guildId}/${item.channel_id}/${item.message_id}))`;
  });

  await interaction.reply({
    content: lines.join('\n'),
    ephemeral: true,
    allowedMentions: { parse: [] },
  });
}
