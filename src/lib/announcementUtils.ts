import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { sanitizeDiscordText } from './config';

export function buildAnnouncementEmbed(title: string, description: string) {
  return new EmbedBuilder()
    .setTitle(sanitizeDiscordText(title))
    .setDescription(sanitizeDiscordText(description))
    .setColor(0x2563eb)
    .setFooter({ text: 'DCISM-HELPER · Community updates' });
}

export function buildAnnouncementButtons(announcementId: number, pptLink: string | null, fbLink: string | null) {
  const buttons: ButtonBuilder[] = [
    new ButtonBuilder().setCustomId(`ask:${announcementId}`).setLabel('💬 Ask DCISM-HELPER').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`feedback:${announcementId}`).setLabel('📝 Feedback').setStyle(ButtonStyle.Secondary),
  ];

  if (pptLink) {
    buttons.unshift(new ButtonBuilder().setLabel('📎 PPT').setStyle(ButtonStyle.Link).setURL(pptLink));
  }
  if (fbLink) {
    buttons.splice(buttons.length === 2 ? 1 : 0, 0, new ButtonBuilder().setLabel('📘 Facebook').setStyle(ButtonStyle.Link).setURL(fbLink));
  }

  return new ActionRowBuilder<ButtonBuilder>().addComponents(...buttons);
}
