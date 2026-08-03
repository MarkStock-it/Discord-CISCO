import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  GEMINI_INPUT_LIMITS,
  parseStructuredResponse,
  summarizeAnnouncement,
} from '../src/lib/gemini';
import { resetConfigForTests } from '../src/lib/config';

const validEnvironment = {
  DISCORD_TOKEN: 'a'.repeat(40),
  DISCORD_CLIENT_ID: '123456789012345678',
  DISCORD_GUILD_ID: '123456789012345678',
  DISCORD_ANNOUNCEMENT_CHANNEL_ID: '123456789012345678',
  OWNER_ID: '223456789012345678',
};

beforeEach(() => {
  Object.assign(process.env, validEnvironment);
  delete process.env.GEMINI_API_KEY;
  resetConfigForTests();
});

describe('Gemini validation and fallback', () => {
  it('validates structured output instead of trusting model text', () => {
    const schema = z.object({ correct: z.boolean() });
    expect(parseStructuredResponse('```json\n{"correct":true}\n```', schema)).toEqual({
      correct: true,
    });
    expect(() => parseStructuredResponse('{"correct":"yes"}', schema)).toThrow();
  });

  it('keeps announcements usable when AI is disabled', async () => {
    const overview = 'Enrollment closes on August 10 at 5:00 PM.';
    await expect(summarizeAnnouncement(overview)).resolves.toBe(overview);
  });

  it('caps long announcement input before using the fallback', async () => {
    const overview = 'x'.repeat(GEMINI_INPUT_LIMITS.announcement + 1_000);
    await expect(summarizeAnnouncement(overview)).resolves.toHaveLength(1_900);
  });
});
