import type { MessageReaction, PartialMessageReaction, PartialUser, User } from 'discord.js';
import { AnnouncementsRepository, CommunityRepository } from '../lib/db';

const announcements = new AnnouncementsRepository();
const community = new CommunityRepository();

export function handleReactionAdd(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
): void {
  handleReaction(reaction, user, true);
}

export function handleReactionRemove(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
): void {
  handleReaction(reaction, user, false);
}

function handleReaction(
  reaction: MessageReaction | PartialMessageReaction,
  user: User | PartialUser,
  enabled: boolean,
): void {
  if (user.bot || reaction.emoji.name !== '✅' || !reaction.message.guildId) return;
  const announcement = announcements.findByMessageId(reaction.message.guildId, reaction.message.id);
  if (!announcement || announcement.status !== 'approved') return;
  community.setRsvp(announcement.guild_id, announcement.id, user.id, enabled);
}
