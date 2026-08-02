import { Client, Message } from 'discord.js';
import { answerFromContext } from '../lib/gemini';
import { getActiveDmSession, getAnnouncementById, updateDmSessionLastActive } from '../lib/db';

export async function handleDmMessage(message: Message) {
  if (message.author.bot) return;

  const session = getActiveDmSession(message.author.id);
  if (!session) {
    await message.reply("I don't have an active announcement context with you — check a recent announcement and hit 'Ask DCISM-HELPER' first.");
    return;
  }

  const announcement = getAnnouncementById(session.announcement_id);
  if (!announcement) {
    await message.reply('The announcement context is no longer available.');
    return;
  }

  const answer = await answerFromContext(announcement.raw_overview, message.content);
  await message.reply(answer);
  updateDmSessionLastActive(message.author.id);
}
