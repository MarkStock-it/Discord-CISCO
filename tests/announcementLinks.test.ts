import { describe, expect, it } from 'vitest';
import { formatAnnouncementLinks, parseAnnouncementLinks } from '../src/lib/announcementLinks';
import { buildAnnouncementButtons, buildAnnouncementEmbed } from '../src/lib/announcementUtils';

describe('announcement links', () => {
  it('parses arbitrary labeled links and round-trips the editor format', () => {
    const input =
      'Slides | https://example.com/slides\n\nRegistration Form | https://example.com/form';
    const links = parseAnnouncementLinks(input);
    expect(links).toEqual([
      { label: 'Slides', url: 'https://example.com/slides' },
      { label: 'Registration Form', url: 'https://example.com/form' },
    ]);
    expect(parseAnnouncementLinks(formatAnnouncementLinks(links))).toEqual(links);
  });

  it('rejects malformed and unsafe links', () => {
    expect(() => parseAnnouncementLinks('Missing separator')).toThrow(/Label \| URL/);
    expect(() => parseAnnouncementLinks('File | file:///secret')).toThrow(/valid http/);
  });

  it('keeps components within five rows and 25 buttons', () => {
    const links = Array.from({ length: 30 }, (_, index) => ({
      label: `Link ${index + 1}`,
      url: `https://example.com/${index + 1}`,
    }));
    const rows = buildAnnouncementButtons(1, links);
    expect(rows).toHaveLength(5);
    expect(rows.flatMap((row) => row.components)).toHaveLength(25);
    expect(buildAnnouncementEmbed('Title', 'Description', links).data.fields?.[0]?.name).toBe(
      'More links',
    );
  });
});
