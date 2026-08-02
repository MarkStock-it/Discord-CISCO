import { MessageReaction, PartialMessageReaction, User, PartialUser } from 'discord.js';
import { addRsvp, removeRsvp } from '../lib/db';

export async function handleReactionAdd(reaction: MessageReaction | PartialMessageReaction, user: User | PartialUser) {
  if (user.bot) return;
  if (reaction.emoji.name !== '✅') return;
  const messageId = reaction.message.id;
  const announcementId = Number(reaction.message.embeds[0]?.title || 0);
  if (!announcementId) return;
  addRsvp(announcementId, user.id);
}

export async function handleReactionRemove(reaction: MessageReaction | PartialMessageReaction, user: User | PartialUser) {
  if (user.bot) return;
  if (reaction.emoji.name !== '✅') return;
  const announcementId = Number(reaction.message.embeds[0]?.title || 0);
  if (!announcementId) return;
  removeRsvp(announcementId, user.id);
}
