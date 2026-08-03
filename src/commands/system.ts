import os from 'node:os';
import { type ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { checkDatabaseHealth } from '../database/connection';
import { createDatabaseBackup } from '../database/backup';
import { AdministrationRepository } from '../lib/db';
import { getConfig } from '../lib/config';
import type { BotCommand } from './types';

const administration = new AdministrationRepository();

export const data = new SlashCommandBuilder()
  .setName('system')
  .setDescription('Owner-only operational information')
  .addSubcommand((subcommand) => subcommand.setName('status').setDescription('Show bot status'))
  .addSubcommand((subcommand) =>
    subcommand.setName('health').setDescription('Run application health checks'),
  )
  .addSubcommand((subcommand) =>
    subcommand.setName('jobs').setDescription('Show persistent scheduled-job state'),
  )
  .addSubcommand((subcommand) =>
    subcommand.setName('version').setDescription('Show the running version'),
  )
  .addSubcommand((subcommand) =>
    subcommand.setName('backup').setDescription('Create a consistent SQLite backup now'),
  );

export const command: BotCommand = {
  data,
  execute,
  ownerOnly: true,
  guildOnly: true,
  cooldownSeconds: 5,
};

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const subcommand = interaction.options.getSubcommand();
  if (subcommand === 'version') {
    await interaction.reply({
      content: `DCISM-HELPER ${process.env.npm_package_version ?? 'development'} · Node ${process.version}`,
      ephemeral: true,
    });
    return;
  }
  if (subcommand === 'jobs') {
    const counts = administration.scheduledJobCounts();
    const description =
      Object.entries(counts)
        .map(([status, count]) => `${status}: ${count}`)
        .join('\n') || 'No persistent jobs are registered.';
    await interaction.reply({ content: description, ephemeral: true });
    return;
  }
  if (subcommand === 'backup') {
    await interaction.deferReply({ ephemeral: true });
    const result = await createDatabaseBackup();
    await interaction.editReply({
      content: `Backup completed: \`${result.filename}\`. Expired backups removed: ${result.removed}.`,
    });
    return;
  }

  const database = checkDatabaseHealth();
  const memoryMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
  const embed = new EmbedBuilder()
    .setTitle(subcommand === 'health' ? 'System health' : 'System status')
    .addFields(
      {
        name: 'Discord',
        value: interaction.client.isReady() ? 'Ready' : 'Not ready',
        inline: true,
      },
      {
        name: 'Database',
        value:
          database.integrity === 'ok' && database.foreignKeyViolations === 0
            ? 'Healthy'
            : 'Needs attention',
        inline: true,
      },
      {
        name: 'AI',
        value: getConfig().GEMINI_API_KEY ? 'Configured (best effort)' : 'Disabled',
        inline: true,
      },
      { name: 'Uptime', value: formatDuration(process.uptime()), inline: true },
      { name: 'Memory', value: `${memoryMb} MiB`, inline: true },
      { name: 'Guilds', value: String(interaction.client.guilds.cache.size), inline: true },
      { name: 'Host', value: `${os.platform()} ${os.arch()}`, inline: true },
    )
    .setTimestamp();
  await interaction.reply({ embeds: [embed], ephemeral: true });
}

function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  return `${days}d ${hours}h ${minutes}m`;
}
