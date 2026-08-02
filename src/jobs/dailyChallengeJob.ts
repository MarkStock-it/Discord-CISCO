import { ActionRowBuilder, ButtonBuilder, ButtonStyle, Client, EmbedBuilder, TextChannel } from 'discord.js';
import cron from 'node-cron';
import { insertChallenge, setChallengePosted, getRecentTopics } from '../lib/db';
import { generateChallenge, pickTopic } from '../lib/gemini';

const DIFFICULTIES: Array<'easy' | 'medium' | 'hard'> = ['easy', 'medium', 'hard'];

export async function postDailyChallenge(client: Client) {
  const channelId = process.env.CHALLENGE_CHANNEL_ID;
  if (!channelId) {
    console.warn('CHALLENGE_CHANNEL_ID is not set; skipping challenge post.');
    return {
      posted: false as const,
      reason: 'CHALLENGE_CHANNEL_ID is not configured.',
    };
  }

  const channel = (await client.channels.fetch(channelId).catch(() => null)) as TextChannel | null;
  if (!channel || !channel.isTextBased()) {
    return {
      posted: false as const,
      reason: 'The configured challenge channel could not be found.',
    };
  }

  const topic = pickTopic(getRecentTopics(7));
  const difficulty = DIFFICULTIES[Math.floor(Math.random() * DIFFICULTIES.length)];
  const { question, expectedApproach } = await generateChallenge(topic, difficulty);

  const id = insertChallenge({ question, expectedApproach, difficulty, topic });

  const embed = new EmbedBuilder()
    .setTitle(`🧠 Daily Challenge — ${difficulty.toUpperCase()}`)
    .setDescription(question)
    .addFields({ name: 'Topic', value: topic, inline: true })
    .setFooter({ text: 'DCISM-HELPER · First correct answer gets a bonus' })
    .setTimestamp();

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`challenge_submit_${id}`)
      .setLabel('Submit Answer')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('✍️'),
  );

  const msg = await channel.send({ embeds: [embed], components: [row] });
  setChallengePosted(id, channel.id, msg.id);
  return { posted: true as const, channel, message: msg };
}

export function scheduleDailyChallenge(client: Client) {
  cron.schedule('0 9 * * *', () => {
    void postDailyChallenge(client).catch((error) => {
      console.error('Daily challenge post failed:', error);
    });
  });
}
