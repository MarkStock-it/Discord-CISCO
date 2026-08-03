import { DateTime } from 'luxon';
import { z } from 'zod';

const snowflake = z.string().regex(/^\d{15,22}$/, 'must be a Discord snowflake');
const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DISCORD_TOKEN: z.string().min(20),
    DISCORD_CLIENT_ID: snowflake,
    DISCORD_GUILD_ID: snowflake,
    DISCORD_ANNOUNCEMENT_CHANNEL_ID: snowflake,
    DISCORD_OWNER_ROLE_ID: snowflake.optional(),
    OWNER_ID: snowflake,
    GEMINI_API_KEY: z.string().min(10).optional(),
    GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash'),
    GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(15_000),
    GEMINI_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(2),
    GEMINI_MIN_INTERVAL_MS: z.coerce.number().int().min(1_000).max(60_000).default(5_000),
    GEMINI_DAILY_REQUEST_LIMIT: z.coerce.number().int().min(1).max(10_000).default(200),
    REQUIRE_APPROVAL: booleanString,
    CHALLENGE_CHANNEL_ID: snowflake.optional(),
    TZ: z
      .string()
      .default('Asia/Manila')
      .refine((zone) => DateTime.local().setZone(zone).isValid, 'must be a valid IANA timezone'),
    DATABASE_PATH: z.string().min(1).optional(),
    BACKUPS_ENABLED: booleanString,
    BACKUP_DIR: z.string().min(1).optional(),
    BACKUP_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(14),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === 'production' && !value.GEMINI_API_KEY) {
      // AI is intentionally optional; this warning is emitted by the startup health check.
      return;
    }
    if (value.DISCORD_OWNER_ROLE_ID === value.OWNER_ID) {
      context.addIssue({
        code: 'custom',
        path: ['DISCORD_OWNER_ROLE_ID'],
        message: 'must be a role ID, not the owner user ID',
      });
    }
  });

export type AppConfig = z.infer<typeof environmentSchema>;

let cachedConfig: AppConfig | undefined;

export function parseEnvironment(environment: NodeJS.ProcessEnv): AppConfig {
  const candidate = Object.fromEntries(
    Object.entries(environment).filter(([, value]) => value !== ''),
  );
  const result = environmentSchema.safeParse(candidate);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}

export function validateEnvironment(): AppConfig {
  cachedConfig ??= parseEnvironment(process.env);
  return cachedConfig;
}

export function getConfig(): AppConfig {
  return cachedConfig ?? validateEnvironment();
}

export function resetConfigForTests(): void {
  cachedConfig = undefined;
}

export function sanitizeDiscordText(value: string): string {
  return value.replace(/@(everyone|here)/gi, '@\u200b$1').replace(/<@&(\d+)>/g, '<@\u200b&$1');
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}
