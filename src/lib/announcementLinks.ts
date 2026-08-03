import { isSafeHttpUrl } from './config';
import { UserInputError } from './errors';

export interface AnnouncementLink {
  label: string;
  url: string;
}

export const MAX_LINK_BUTTONS = 23;

export function parseAnnouncementLinks(value: string): AnnouncementLink[] {
  const links: AnnouncementLink[] = [];
  for (const [index, rawLine] of value.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line) continue;
    const separator = line.indexOf('|');
    if (separator < 1) {
      throw new UserInputError(`Link line ${index + 1} must use “Label | URL”.`);
    }
    const label = line.slice(0, separator).trim();
    const url = line.slice(separator + 1).trim();
    if (!label || label.length > 80) {
      throw new UserInputError(`Link line ${index + 1} needs a label of 1–80 characters.`);
    }
    if (!isSafeHttpUrl(url) || url.length > 512) {
      throw new UserInputError(`Link line ${index + 1} needs a valid http:// or https:// URL.`);
    }
    links.push({ label, url });
  }
  return links;
}

export function formatAnnouncementLinks(links: AnnouncementLink[]): string {
  return links.map(({ label, url }) => `${label} | ${url}`).join('\n');
}

export function linksForContext(links: AnnouncementLink[]): string {
  if (!links.length) return '';
  return `\n\nReferenced links:\n${links.map(({ label, url }) => `- ${label}: ${url}`).join('\n')}`;
}
