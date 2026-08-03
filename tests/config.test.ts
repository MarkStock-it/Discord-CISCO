import { describe, expect, it } from 'vitest';
import { parseEnvironment } from '../src/lib/config';

const validEnvironment = {
  DISCORD_TOKEN: 'a'.repeat(40),
  DISCORD_CLIENT_ID: '123456789012345678',
  DISCORD_GUILD_ID: '123456789012345678',
  DISCORD_ANNOUNCEMENT_CHANNEL_ID: '123456789012345678',
  OWNER_ID: '223456789012345678',
};

describe('environment validation', () => {
  it('accepts a non-AI configuration and applies safe defaults', () => {
    const config = parseEnvironment(validEnvironment);
    expect(config.GEMINI_API_KEY).toBeUndefined();
    expect(config.TZ).toBe('Asia/Manila');
    expect(config.GEMINI_TIMEOUT_MS).toBe(15_000);
    expect(config.GEMINI_MIN_INTERVAL_MS).toBe(5_000);
    expect(config.GEMINI_DAILY_REQUEST_LIMIT).toBe(200);
  });

  it('rejects missing Discord credentials without exposing values', () => {
    expect(() => parseEnvironment({})).toThrow(/DISCORD_TOKEN/);
  });

  it('rejects invalid timezones and unsafe timeout values', () => {
    expect(() =>
      parseEnvironment({ ...validEnvironment, TZ: 'Moon/Base', GEMINI_TIMEOUT_MS: '50' }),
    ).toThrow(/timezone|milliseconds|greater/i);
  });
});
