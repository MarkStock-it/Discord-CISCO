import type Database from 'better-sqlite3';
import { getDatabase } from '../connection';

export interface GuildSettings {
  guild_id: string;
  announcement_channel_id: string | null;
  feedback_channel_id: string | null;
  approval_channel_id: string | null;
  challenge_channel_id: string | null;
  digest_channel_id: string | null;
  logging_channel_id: string | null;
  moderator_role_id: string | null;
  require_approval: number;
  timezone: string;
  ai_enabled: number;
  created_at: string;
  updated_at: string;
}

export class AdministrationRepository {
  constructor(private readonly database: Database.Database = getDatabase()) {}

  getGuildSettings(guildId: string): GuildSettings | undefined {
    return this.database.prepare('SELECT * FROM guild_settings WHERE guild_id = ?').get(guildId) as
      GuildSettings | undefined;
  }

  ensureGuildSettings(
    guildId: string,
    defaults: {
      announcementChannelId?: string;
      challengeChannelId?: string;
      requireApproval: boolean;
      timezone: string;
    },
  ): GuildSettings {
    this.database
      .prepare(
        `INSERT OR IGNORE INTO guild_settings (
          guild_id, announcement_channel_id, challenge_channel_id, require_approval, timezone
        ) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        guildId,
        defaults.announcementChannelId ?? null,
        defaults.challengeChannelId ?? null,
        defaults.requireApproval ? 1 : 0,
        defaults.timezone,
      );
    return this.getGuildSettings(guildId) as GuildSettings;
  }

  updateGuildSetting(
    guildId: string,
    key:
      | 'announcement_channel_id'
      | 'feedback_channel_id'
      | 'approval_channel_id'
      | 'challenge_channel_id'
      | 'digest_channel_id'
      | 'logging_channel_id'
      | 'moderator_role_id'
      | 'timezone'
      | 'require_approval'
      | 'ai_enabled',
    value: string | number | null,
  ): void {
    this.database
      .prepare(
        `UPDATE guild_settings
         SET ${key} = ?, updated_at = CURRENT_TIMESTAMP
         WHERE guild_id = ?`,
      )
      .run(value, guildId);
  }

  scheduledJobCounts(): Record<string, number> {
    const rows = this.database
      .prepare('SELECT status, COUNT(*) AS count FROM scheduled_jobs GROUP BY status')
      .all() as Array<{ status: string; count: number }>;
    return Object.fromEntries(rows.map((row) => [row.status, row.count]));
  }

  addAudit(input: {
    guildId: string;
    actorUserId: string;
    action: string;
    entityType?: string;
    entityId?: string;
    metadata?: Record<string, string | number | boolean | null>;
  }): number {
    const result = this.database
      .prepare(
        `INSERT INTO audit_logs (
          guild_id, actor_user_id, action, entity_type, entity_id, metadata_json
        ) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.guildId,
        input.actorUserId,
        input.action,
        input.entityType ?? null,
        input.entityId ?? null,
        JSON.stringify(input.metadata ?? {}),
      );
    return Number(result.lastInsertRowid);
  }

  recentAudit(
    guildId: string,
    filters: { userId?: string; action?: string; limit?: number } = {},
  ): Array<{
    id: number;
    actor_user_id: string;
    action: string;
    entity_type: string | null;
    entity_id: string | null;
    created_at: string;
  }> {
    const clauses = ['guild_id = @guildId'];
    if (filters.userId) clauses.push('actor_user_id = @userId');
    if (filters.action) clauses.push('action = @action');
    return this.database
      .prepare(
        `SELECT id, actor_user_id, action, entity_type, entity_id, created_at
         FROM audit_logs
         WHERE ${clauses.join(' AND ')}
         ORDER BY created_at DESC
         LIMIT @limit`,
      )
      .all({
        guildId,
        userId: filters.userId,
        action: filters.action,
        limit: Math.min(Math.max(filters.limit ?? 10, 1), 25),
      }) as Array<{
      id: number;
      actor_user_id: string;
      action: string;
      entity_type: string | null;
      entity_id: string | null;
      created_at: string;
    }>;
  }
}
