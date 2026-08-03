import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { sanitizeDiscordText } from './config';
import { buildCustomId } from '../interactions/customId';

export function buildAnnouncementEmbed(title: string, description: string) {
  return new EmbedBuilder()
    .setTitle(sanitizeDiscordText(title))
    .setDescription(sanitizeDiscordText(description))
    .setColor(0x2563eb)
    .setFooter({ text: 'DCISM-HELPER · Community updates' });
}

export function buildAnnouncementButtons(
  announcementId: number,
  pptLink: string | null,
  fbLink: string | null,
) {
  const buttons: ButtonBuilder[] = [
    new ButtonBuilder()
      .setCustomId(buildCustomId('announcement', 'ask', announcementId))
      .setLabel('Ask about this')
      .setEmoji('💬')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(buildCustomId('announcement', 'feedback', announcementId))
      .setLabel('Send feedback')
      .setEmoji('📝')
      .setStyle(ButtonStyle.Secondary),
  ];

  if (pptLink) {
    buttons.unshift(
      new ButtonBuilder().setLabel('📎 PPT').setStyle(ButtonStyle.Link).setURL(pptLink),
    );
  }
  if (fbLink) {
    buttons.splice(
      buttons.length === 2 ? 1 : 0,
      0,
      new ButtonBuilder().setLabel('📘 Facebook').setStyle(ButtonStyle.Link).setURL(fbLink),
    );
  }

  return new ActionRowBuilder<ButtonBuilder>().addComponents(...buttons);
}
