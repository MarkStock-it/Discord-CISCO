import { DateTime } from 'luxon';
import {
  ChannelType,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import { AdministrationRepository } from '../lib/db';
import { getConfig } from '../lib/config';
import { UserInputError } from '../lib/errors';
import type { BotCommand } from './types';

const administration = new AdministrationRepository();
const channelKinds = [
  ['announcement', 'announcement_channel_id'],
  ['feedback', 'feedback_channel_id'],
  ['approval', 'approval_channel_id'],
  ['challenge', 'challenge_channel_id'],
  ['digest', 'digest_channel_id'],
  ['logging', 'logging_channel_id'],
] as const;

export const data = new SlashCommandBuilder()
  .setName('settings')
  .setDescription('Configure this server')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand((subcommand) => subcommand.setName('view').setDescription('View current settings'))
  .addSubcommand((subcommand) =>
    subcommand
      .setName('channel')
      .setDescription('Configure a bot channel')
      .addStringOption((option) => {
        option.setName('kind').setDescription('Channel purpose').setRequired(true);
        for (const [name] of channelKinds) option.addChoices({ name, value: name });
        return option;
      })
      .addChannelOption((option) =>
        option
          .setName('channel')
          .setDescription('Channel in this server')
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
          .setRequired(true),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('role')
      .setDescription('Configure the moderator role')
      .addRoleOption((option) =>
        option.setName('moderator').setDescription('Moderator role').setRequired(true),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('timezone')
      .setDescription('Set an IANA timezone, such as Asia/Manila')
      .addStringOption((option) =>
        option
          .setName('timezone')
          .setDescription('IANA timezone')
          .setMaxLength(64)
          .setRequired(true),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('feature')
      .setDescription('Enable or disable a feature')
      .addStringOption((option) =>
        option
          .setName('feature')
          .setDescription('Feature')
          .addChoices(
            { name: 'announcement approval', value: 'require_approval' },
            { name: 'AI enhancements', value: 'ai_enabled' },
          )
          .setRequired(true),
      )
      .addBooleanOption((option) =>
        option.setName('enabled').setDescription('Enabled').setRequired(true),
      ),
  );

export const command: BotCommand = {
  data,
  execute,
  adminOnly: true,
  guildOnly: true,
  cooldownSeconds: 3,
};

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const guildId = interaction.guildId!;
  const config = getConfig();
  administration.ensureGuildSettings(guildId, {
    announcementChannelId: config.DISCORD_ANNOUNCEMENT_CHANNEL_ID,
    challengeChannelId: config.CHALLENGE_CHANNEL_ID,
    requireApproval: config.REQUIRE_APPROVAL,
    timezone: config.TZ,
  });
  const subcommand = interaction.options.getSubcommand();
  if (subcommand === 'view') {
    const settings = administration.getGuildSettings(guildId)!;
    await interaction.reply({
      content: [
        `Announcement: ${mentionChannel(settings.announcement_channel_id)}`,
        `Feedback: ${mentionChannel(settings.feedback_channel_id)}`,
        `Approval: ${mentionChannel(settings.approval_channel_id)}`,
        `Challenge: ${mentionChannel(settings.challenge_channel_id)}`,
        `Moderator: ${settings.moderator_role_id ? `<@&${settings.moderator_role_id}>` : 'Not configured'}`,
        `Timezone: \`${settings.timezone}\``,
        `Approval required: ${Boolean(settings.require_approval)}`,
        `AI enabled: ${Boolean(settings.ai_enabled)}`,
      ].join('\n'),
      ephemeral: true,
      allowedMentions: { parse: [] },
    });
    return;
  }

  let action: string;
  let value: string;
  if (subcommand === 'channel') {
    const kind = interaction.options.getString('kind', true);
    const mapping = channelKinds.find(([name]) => name === kind);
    if (!mapping) throw new UserInputError('Unknown channel setting.');
    const channel = interaction.options.getChannel('channel', true);
    if (!interaction.guild?.channels.cache.has(channel.id)) {
      throw new UserInputError('Select a channel from this server.');
    }
    administration.updateGuildSetting(guildId, mapping[1], channel.id);
    action = `settings.channel.${kind}`;
    value = channel.id;
  } else if (subcommand === 'role') {
    const selectedRole = interaction.options.getRole('moderator', true);
    const role = interaction.guild?.roles.cache.get(selectedRole.id);
    if (!role || role.managed || role.permissions.has(PermissionFlagsBits.Administrator)) {
      throw new UserInputError('Choose a non-managed, non-administrator role from this server.');
    }
    administration.updateGuildSetting(guildId, 'moderator_role_id', role.id);
    action = 'settings.role.moderator';
    value = role.id;
  } else if (subcommand === 'timezone') {
    const timezone = interaction.options.getString('timezone', true);
    if (!DateTime.local().setZone(timezone).isValid) {
      throw new UserInputError('Use a valid IANA timezone, such as Asia/Manila.');
    }
    administration.updateGuildSetting(guildId, 'timezone', timezone);
    action = 'settings.timezone';
    value = timezone;
  } else {
    const feature = interaction.options.getString('feature', true) as
      'require_approval' | 'ai_enabled';
    const enabled = interaction.options.getBoolean('enabled', true);
    administration.updateGuildSetting(guildId, feature, enabled ? 1 : 0);
    action = `settings.feature.${feature}`;
    value = String(enabled);
  }

  administration.addAudit({
    guildId,
    actorUserId: interaction.user.id,
    action: 'settings.changed',
    entityType: 'guild_settings',
    entityId: guildId,
    metadata: { setting: action, value },
  });
  await interaction.reply({ content: 'Server setting updated.', ephemeral: true });
}

function mentionChannel(id: string | null): string {
  return id ? `<#${id}>` : 'Not configured';
}
