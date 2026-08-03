import { createHmac } from 'node:crypto';
import { getConfig } from './config';

export function anonymizeUserId(userId: string): string {
  const digest = createHmac('sha256', getConfig().DISCORD_TOKEN)
    .update(`feedback:${userId}`)
    .digest('hex')
    .slice(0, 24);
  return `anonymous:${digest}`;
}
