import { DateTime } from 'luxon';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ChatInputCommandInteraction,
  type Client,
  ModalBuilder,
  type ModalSubmitInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { AdministrationRepository, AnnouncementsRepository, type AnnouncementRow } from '../lib/db';
import { getConfig, isSafeHttpUrl } from '../lib/config';
import { UserInputError } from '../lib/errors';
import { summarizeAnnouncement } from '../lib/gemini';
import { buildCustomId } from '../interactions/customId';
import { buildAnnouncementButtons, buildAnnouncementEmbed } from '../lib/announcementUtils';
import type { BotCommand } from './types';

const announcements = new AnnouncementsRepository();
const administration = new AdministrationRepository();

export const data = new SlashCommandBuilder()
  .setName('announce')
  .setDescription('Create a reviewed, student-facing announcement')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export const command: BotCommand = {
  data,
  execute,
  adminOnly: true,
  guildOnly: true,
  cooldownSeconds: 10,
};

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const modal = new ModalBuilder()
    .setCustomId('announcement:create')
    .setTitle('Create announcement');
  const titleInput = new TextInputBuilder()
    .setCustomId('title')
    .setLabel('Title')
    .setStyle(TextInputStyle.Short)
    .setMinLength(3)
    .setMaxLength(200)
    .setRequired(true);
  const overviewInput = new TextInputBuilder()
    .setCustomId('overview')
    .setLabel('Overview')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(10)
    .setMaxLength(4_000)
    .setRequired(true);
  const eventTimeInput = new TextInputBuilder()
    .setCustomId('event_time')
    .setLabel('Event time: YYYY-MM-DD HH:mm (optional)')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(16)
    .setRequired(false);
  const pptLinkInput = new TextInputBuilder()
    .setCustomId('ppt_link')
    .setLabel('Presentation link (optional)')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(500)
    .setRequired(false);
  const fbLinkInput = new TextInputBuilder()
    .setCustomId('fb_link')
    .setLabel('Facebook link (optional)')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(500)
    .setRequired(false);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(overviewInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(eventTimeInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(pptLinkInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(fbLinkInput),
  );
  await interaction.showModal(modal);
}

export async function handleModalSubmit(interaction: ModalSubmitInteraction): Promise<void> {
  if (interaction.customId !== 'announcement:create' && interaction.customId !== 'announce-modal') {
    return;
  }
  if (!interaction.guildId) throw new UserInputError('This form must be submitted in a server.');
  await interaction.deferReply({ ephemeral: true });

  const config = getConfig();
  const settings = administration.ensureGuildSettings(interaction.guildId, {
    announcementChannelId: config.DISCORD_ANNOUNCEMENT_CHANNEL_ID,
    challengeChannelId: config.CHALLENGE_CHANNEL_ID,
    requireApproval: config.REQUIRE_APPROVAL,
    timezone: config.TZ,
  });
  const title = interaction.fields.getTextInputValue('title').trim();
  const overview = interaction.fields.getTextInputValue('overview').trim();
  const eventTimeText = interaction.fields.getTextInputValue('event_time').trim();
  const pptLink = optionalUrl(interaction.fields.getTextInputValue('ppt_link'));
  const fbLink = optionalUrl(interaction.fields.getTextInputValue('fb_link'));
  const eventTime = parseEventTime(eventTimeText, settings.timezone);
  const summary = await summarizeAnnouncement(overview);
  const channelId = settings.announcement_channel_id;
  if (!channelId) throw new UserInputError('Configure an announcement channel before posting.');

  const id = announcements.create({
    guildId: interaction.guildId,
    title,
    rawOverview: overview,
    summary,
    pptLink,
    fbLink,
    channelId,
    eventTime,
    status: settings.require_approval ? 'pending' : 'approved',
  });

  administration.addAudit({
    guildId: interaction.guildId,
    actorUserId: interaction.user.id,
    action: 'announcement.created',
    entityType: 'announcement',
    entityId: String(id),
    metadata: { requiresApproval: Boolean(settings.require_approval) },
  });

  if (settings.require_approval) {
    await sendApprovalRequest(interaction, id, title, summary);
    await interaction.editReply({
      content: `Announcement #${id} was saved and sent for approval. Nothing has been published yet.`,
    });
    return;
  }

  const record = announcements.findById(interaction.guildId, id);
  if (!record || !(await publishStoredAnnouncement(interaction.client, record))) {
    await interaction.editReply({
      content: `Announcement #${id} was saved, but the configured channel could not be reached.`,
    });
    return;
  }
  await interaction.editReply({ content: `Announcement #${id} was published successfully.` });
}

export async function publishStoredAnnouncement(
  client: Client,
  announcement: AnnouncementRow,
): Promise<boolean> {
  const channel = await client.channels.fetch(announcement.channel_id).catch(() => null);
  if (!channel?.isSendable()) return false;

  const embed = buildAnnouncementEmbed(announcement.title, announcement.summary).addFields({
    name: 'Reference',
    value: `Announcement #${announcement.id}`,
    inline: true,
  });
  if (announcement.event_time) {
    const epoch = Math.floor(DateTime.fromISO(announcement.event_time).toSeconds());
    embed.addFields({ name: 'When', value: `<t:${epoch}:F> (<t:${epoch}:R>)`, inline: false });
  }

  const message = await channel.send({
    content: announcement.target_role_id ? `<@&${announcement.target_role_id}>` : undefined,
    embeds: [embed],
    components: [
      buildAnnouncementButtons(announcement.id, announcement.ppt_link, announcement.fb_link),
    ],
    allowedMentions: announcement.target_role_id
      ? { roles: [announcement.target_role_id], users: [], repliedUser: false }
      : { parse: [], repliedUser: false },
  });
  announcements.setMessageId(announcement.guild_id, announcement.id, message.id);
  return true;
}

function parseEventTime(value: string, timezone: string): string | null {
  if (!value) return null;
  const parsed = DateTime.fromFormat(value, 'yyyy-MM-dd HH:mm', { zone: timezone });
  if (!parsed.isValid || parsed <= DateTime.now()) {
    throw new UserInputError(
      `Event time must be a valid future date in ${timezone}, formatted YYYY-MM-DD HH:mm.`,
    );
  }
  return parsed.toUTC().toISO();
}

function optionalUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!isSafeHttpUrl(trimmed)) {
    throw new UserInputError('Links must be valid http:// or https:// URLs.');
  }
  return trimmed;
}

async function sendApprovalRequest(
  interaction: ModalSubmitInteraction,
  id: number,
  title: string,
  summary: string,
): Promise<void> {
  const owner = await interaction.client.users.fetch(getConfig().OWNER_ID).catch(() => null);
  if (!owner) throw new UserInputError('The configured approver could not be reached.');
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('announcement', 'approve', id))
      .setLabel('Approve and publish')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(buildCustomId('announcement', 'reject', id))
      .setLabel('Reject')
      .setStyle(ButtonStyle.Danger),
  );
  await owner.send({
    content: `Approval request from guild ${interaction.guild?.name ?? interaction.guildId}`,
    embeds: [buildAnnouncementEmbed(title, summary)],
    components: [row],
    allowedMentions: { parse: [] },
  });
}
