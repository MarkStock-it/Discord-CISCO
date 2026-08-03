import type Database from 'better-sqlite3';
import { getDatabase } from '../connection';

export class CommunityRepository {
  constructor(private readonly database: Database.Database = getDatabase()) {}

  addFeedback(
    guildId: string,
    announcementId: number | null,
    userId: string,
    content: string,
    anonymous: boolean,
  ): number {
    const result = this.database
      .prepare(
        `INSERT INTO feedback (guild_id, announcement_id, user_id, content, anonymous)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(guildId, announcementId, userId, content, anonymous ? 1 : 0);
    return Number(result.lastInsertRowid);
  }

  upsertDmSession(guildId: string, userId: string, announcementId: number): void {
    this.database
      .prepare(
        `INSERT INTO guild_dm_sessions (guild_id, user_id, announcement_id, last_active)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(guild_id, user_id) DO UPDATE SET
           announcement_id = excluded.announcement_id,
           last_active = CURRENT_TIMESTAMP`,
      )
      .run(guildId, userId, announcementId);
  }

  getActiveDmSession(
    userId: string,
  ):
    | { guild_id: string; user_id: string; announcement_id: number; last_active: string }
    | undefined {
    return this.database
      .prepare(
        `SELECT * FROM guild_dm_sessions
         WHERE user_id = ? AND datetime(last_active) >= datetime('now', '-24 hours')`,
      )
      .get(userId) as
      | { guild_id: string; user_id: string; announcement_id: number; last_active: string }
      | undefined;
  }

  touchDmSession(userId: string): void {
    this.database
      .prepare('UPDATE guild_dm_sessions SET last_active = CURRENT_TIMESTAMP WHERE user_id = ?')
      .run(userId);
  }

  setRsvp(guildId: string, announcementId: number, userId: string, enabled: boolean): boolean {
    if (enabled) {
      return (
        this.database
          .prepare(
            `INSERT OR IGNORE INTO rsvps (guild_id, announcement_id, user_id)
             VALUES (?, ?, ?)`,
          )
          .run(guildId, announcementId, userId).changes === 1
      );
    }
    return (
      this.database
        .prepare('DELETE FROM rsvps WHERE guild_id = ? AND announcement_id = ? AND user_id = ?')
        .run(guildId, announcementId, userId).changes === 1
    );
  }

  getRsvps(guildId: string, announcementId: number): Array<{ user_id: string }> {
    return this.database
      .prepare('SELECT user_id FROM rsvps WHERE guild_id = ? AND announcement_id = ?')
      .all(guildId, announcementId) as Array<{ user_id: string }>;
  }

  setDigestSubscription(guildId: string, userId: string, subscribed: boolean): boolean {
    if (subscribed) {
      return (
        this.database
          .prepare(
            `INSERT OR IGNORE INTO guild_digest_subscribers (guild_id, user_id) VALUES (?, ?)`,
          )
          .run(guildId, userId).changes === 1
      );
    }
    return (
      this.database
        .prepare('DELETE FROM guild_digest_subscribers WHERE guild_id = ? AND user_id = ?')
        .run(guildId, userId).changes === 1
    );
  }

  getDigestSubscribers(guildId: string): Array<{ user_id: string }> {
    return this.database
      .prepare('SELECT user_id FROM guild_digest_subscribers WHERE guild_id = ?')
      .all(guildId) as Array<{ user_id: string }>;
  }
}
