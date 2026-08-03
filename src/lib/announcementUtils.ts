import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { buildCustomId } from '../interactions/customId';
import { MAX_LINK_BUTTONS, type AnnouncementLink } from './announcementLinks';
import { sanitizeDiscordText } from './config';

export function buildAnnouncementEmbed(
  title: string,
  description: string,
  links: AnnouncementLink[] = [],
) {
  const embed = new EmbedBuilder()
    .setTitle(sanitizeDiscordText(title))
    .setDescription(sanitizeDiscordText(description))
    .setColor(0x2563eb)
    .setFooter({ text: 'DCISM-HELPER · Community updates' });
  if (links.length > MAX_LINK_BUTTONS) {
    embed.addFields({
      name: 'More links',
      value: `${links.length - MAX_LINK_BUTTONS} additional link(s) are available through “Ask about this”.`,
    });
  }
  return embed;
}

export function buildAnnouncementButtons(
  announcementId: number,
  links: AnnouncementLink[],
): ActionRowBuilder<ButtonBuilder>[] {
  const buttons = links
    .slice(0, MAX_LINK_BUTTONS)
    .map(({ label, url }) =>
      new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Link).setURL(url),
    );
  buttons.push(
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
  );

  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let index = 0; index < buttons.length; index += 5) {
    rows.push(
      new ActionRowBuilder<ButtonBuilder>().addComponents(...buttons.slice(index, index + 5)),
    );
  }
  return rows;
}
