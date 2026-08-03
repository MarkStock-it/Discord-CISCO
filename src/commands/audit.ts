import {
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import { AdministrationRepository } from '../lib/db';
import type { BotCommand } from './types';

const administration = new AdministrationRepository();

export const data = new SlashCommandBuilder()
  .setName('audit')
  .setDescription('Review administrative activity in this server')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand((subcommand) =>
    subcommand.setName('recent').setDescription('Show recent administrative activity'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('user')
      .setDescription('Show actions by one administrator')
      .addUserOption((option) =>
        option.setName('user').setDescription('Administrator').setRequired(true),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('action')
      .setDescription('Filter audit history by action')
      .addStringOption((option) =>
        option
          .setName('action')
          .setDescription('For example: announcement.edited')
          .setMinLength(3)
          .setMaxLength(80)
          .setRequired(true),
      ),
  );

export const command: BotCommand = {
  data,
  execute,
  adminOnly: true,
  guildOnly: true,
  cooldownSeconds: 5,
};

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const subcommand = interaction.options.getSubcommand();
  const rows = administration.recentAudit(interaction.guildId!, {
    userId: subcommand === 'user' ? interaction.options.getUser('user', true).id : undefined,
    action: subcommand === 'action' ? interaction.options.getString('action', true) : undefined,
  });
  if (!rows.length) {
    await interaction.reply({ content: 'No matching audit entries were found.', ephemeral: true });
    return;
  }
  const content = rows
    .map((row) => {
      const epoch = Math.floor(new Date(row.created_at).getTime() / 1_000);
      const entity = row.entity_id ? ` · ${row.entity_type ?? 'entity'} #${row.entity_id}` : '';
      return `• <t:${epoch}:R> · <@${row.actor_user_id}> · \`${row.action}\`${entity}`;
    })
    .join('\n');
  await interaction.reply({
    content,
    ephemeral: true,
    allowedMentions: { parse: [] },
  });
}
