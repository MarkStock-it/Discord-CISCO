import pino from 'pino';

const REDACT_PATHS = [
  'token',
  '*.token',
  'apiKey',
  '*.apiKey',
  'authorization',
  '*.authorization',
  'content',
  '*.content',
  'rawOverview',
  '*.rawOverview',
];

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: {
    paths: REDACT_PATHS,
    censor: '[REDACTED]',
  },
  base: {
    service: 'dcism-helper',
    version: process.env.npm_package_version,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function toErrorContext(error: unknown): {
  errorType: string;
  message: string;
  code?: string;
} {
  if (error instanceof Error) {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined;
    return { errorType: error.name, message: error.message, ...(code ? { code } : {}) };
  }
  return { errorType: 'UnknownError', message: 'A non-Error value was thrown' };
}
