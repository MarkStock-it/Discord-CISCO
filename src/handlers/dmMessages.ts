import type { Message } from 'discord.js';
import { AnnouncementsRepository, CommunityRepository } from '../lib/db';
import { answerFromContext } from '../lib/gemini';
import { linksForContext } from '../lib/announcementLinks';

const announcements = new AnnouncementsRepository();
const community = new CommunityRepository();

export async function handleDmMessage(message: Message): Promise<void> {
  if (message.author.bot) return;
  if (message.content.length > 2_000) {
    await message.reply('Please keep questions under 2,000 characters.');
    return;
  }
  const session = community.getActiveDmSession(message.author.id);
  if (!session) {
    await message.reply(
      'I do not have an active announcement context. Use “Ask about this” on a recent announcement first.',
    );
    return;
  }
  const announcement = announcements.findById(session.guild_id, session.announcement_id);
  if (!announcement || announcement.status !== 'approved') {
    await message.reply('That announcement context is no longer available.');
    return;
  }
  const answer = await answerFromContext(
    announcement.raw_overview + linksForContext(announcement.links),
    message.content,
  );
  await message.reply({ content: answer.slice(0, 2_000), allowedMentions: { parse: [] } });
  community.touchDmSession(message.author.id);
}
