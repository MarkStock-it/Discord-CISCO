import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type Client,
  EmbedBuilder,
} from 'discord.js';
import cron from 'node-cron';
import { AdministrationRepository, ChallengesRepository } from '../lib/db';
import { getConfig } from '../lib/config';
import { buildCustomId } from '../interactions/customId';
import { generateChallenge, pickTopic } from '../lib/gemini';
import { jobManager } from './jobManager';

const challenges = new ChallengesRepository();
const administration = new AdministrationRepository();
const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export async function postDailyChallenge(client: Client, guildId: string) {
  const config = getConfig();
  const settings = administration.ensureGuildSettings(guildId, {
    announcementChannelId: config.DISCORD_ANNOUNCEMENT_CHANNEL_ID,
    challengeChannelId: config.CHALLENGE_CHANNEL_ID,
    requireApproval: config.REQUIRE_APPROVAL,
    timezone: config.TZ,
  });
  const channelId = settings.challenge_channel_id;
  if (!channelId) {
    return { posted: false as const, reason: 'A challenge channel is not configured.' };
  }
  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (!channel?.isSendable()) {
    return {
      posted: false as const,
      reason: 'The configured challenge channel could not be reached.',
    };
  }

  const topic = pickTopic(challenges.recentTopics(guildId, 7));
  const difficulty = DIFFICULTIES[Math.floor(Math.random() * DIFFICULTIES.length)];
  const generated = await generateChallenge(topic, difficulty);
  const id = challenges.create(guildId, { ...generated, difficulty, topic });
  const embed = new EmbedBuilder()
    .setTitle(`Daily challenge — ${difficulty}`)
    .setDescription(generated.question)
    .addFields({ name: 'Topic', value: topic, inline: true })
    .setFooter({ text: `Challenge #${id} · First correct answer earns a five-point bonus` })
    .setTimestamp();
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(buildCustomId('challenge', 'submit', id))
      .setLabel('Submit answer')
      .setEmoji('✍️')
      .setStyle(ButtonStyle.Primary),
  );
  const message = await channel.send({
    embeds: [embed],
    components: [row],
    allowedMentions: { parse: [] },
  });
  challenges.setPosted(guildId, id, channel.id, message.id);
  return { posted: true as const, channel, message };
}

export function scheduleDailyChallenge(client: Client, guildId: string): void {
  const timezone = administration.getGuildSettings(guildId)?.timezone ?? getConfig().TZ;
  const task = cron.schedule(
    '0 9 * * *',
    () => {
      void jobManager.runExclusive(`daily-challenge:${guildId}`, async () => {
        await postDailyChallenge(client, guildId);
      });
    },
    { timezone },
  );
  jobManager.registerCron(`daily-challenge:${guildId}`, task);
}
