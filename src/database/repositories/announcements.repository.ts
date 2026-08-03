import type Database from 'better-sqlite3';
import { getDatabase } from '../connection';
import type { AnnouncementLink } from '../../lib/announcementLinks';

export interface AnnouncementRow {
  id: number;
  guild_id: string;
  title: string;
  raw_overview: string;
  summary: string;
  links: AnnouncementLink[];
  channel_id: string;
  message_id: string;
  event_time: string | null;
  target_role_id: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'deleted';
  reminder_sent: number;
  created_at: string;
}

export interface AnnouncementInput {
  guildId: string;
  title: string;
  rawOverview: string;
  summary: string;
  links: AnnouncementLink[];
  channelId: string;
  eventTime?: string | null;
  targetRoleId?: string | null;
  status?: AnnouncementRow['status'];
}

export class AnnouncementsRepository {
  constructor(private readonly database: Database.Database = getDatabase()) {}

  create(input: AnnouncementInput): number {
    return this.database.transaction(() => {
      const result = this.database
        .prepare(
          `INSERT INTO announcements (
          guild_id, title, raw_overview, summary, channel_id,
          event_time, target_role_id, status
        ) VALUES (
          @guildId, @title, @rawOverview, @summary, @channelId,
          @eventTime, @targetRoleId, @status
        )`,
        )
        .run({
          ...input,
          eventTime: input.eventTime ?? null,
          targetRoleId: input.targetRoleId ?? null,
          status: input.status ?? 'approved',
        });
      const id = Number(result.lastInsertRowid);
      this.replaceLinks(id, input.links);
      return id;
    })();
  }

  findById(guildId: string, id: number): AnnouncementRow | undefined {
    const row = this.database
      .prepare('SELECT * FROM announcements WHERE guild_id = ? AND id = ?')
      .get(guildId, id) as AnnouncementRow | undefined;
    return this.withLinks(row);
  }

  findByIdForOwnerApproval(id: number): AnnouncementRow | undefined {
    const row = this.database
      .prepare("SELECT * FROM announcements WHERE id = ? AND status = 'pending'")
      .get(id) as AnnouncementRow | undefined;
    return this.withLinks(row);
  }

  findByMessageId(guildId: string, messageId: string): AnnouncementRow | undefined {
    const row = this.database
      .prepare('SELECT * FROM announcements WHERE guild_id = ? AND message_id = ?')
      .get(guildId, messageId) as AnnouncementRow | undefined;
    return this.withLinks(row);
  }

  setMessageId(guildId: string, id: number, messageId: string): boolean {
    return (
      this.database
        .prepare('UPDATE announcements SET message_id = ? WHERE guild_id = ? AND id = ?')
        .run(messageId, guildId, id).changes === 1
    );
  }

  updateStatus(guildId: string, id: number, status: AnnouncementRow['status']): boolean {
    return (
      this.database
        .prepare('UPDATE announcements SET status = ? WHERE guild_id = ? AND id = ?')
        .run(status, guildId, id).changes === 1
    );
  }

  updateDetails(
    guildId: string,
    id: number,
    input: Omit<AnnouncementInput, 'guildId' | 'channelId' | 'status'>,
  ): boolean {
    return this.database.transaction(() => {
      const changed =
        this.database
          .prepare(
            `UPDATE announcements
           SET title = @title,
               raw_overview = @rawOverview,
               summary = @summary,
               event_time = @eventTime,
               target_role_id = @targetRoleId
           WHERE guild_id = @guildId AND id = @id`,
          )
          .run({
            guildId,
            id,
            ...input,
            eventTime: input.eventTime ?? null,
            targetRoleId: input.targetRoleId ?? null,
          }).changes === 1;
      if (changed) this.replaceLinks(id, input.links);
      return changed;
    })();
  }

  delete(guildId: string, id: number): boolean {
    const remove = this.database.transaction(() => {
      this.database
        .prepare('DELETE FROM feedback WHERE guild_id = ? AND announcement_id = ?')
        .run(guildId, id);
      this.database
        .prepare('DELETE FROM guild_dm_sessions WHERE guild_id = ? AND announcement_id = ?')
        .run(guildId, id);
      this.database
        .prepare('DELETE FROM rsvps WHERE guild_id = ? AND announcement_id = ?')
        .run(guildId, id);
      return (
        this.database
          .prepare('DELETE FROM announcements WHERE guild_id = ? AND id = ?')
          .run(guildId, id).changes === 1
      );
    });
    return remove();
  }

  search(guildId: string, query: string, limit = 5): AnnouncementRow[] {
    const escapedQuery = query.replace(/[\\%_]/g, '\\$&');
    const rows = this.database
      .prepare(
        `SELECT * FROM announcements
         WHERE guild_id = ?
           AND status = 'approved'
           AND (title LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\')
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(guildId, `%${escapedQuery}%`, `%${escapedQuery}%`, limit) as AnnouncementRow[];
    return rows.map((row) => this.withLinks(row)!);
  }

  dueForReminder(nowIso: string, untilIso: string, guildId?: string): AnnouncementRow[] {
    const guildClause = guildId ? 'AND guild_id = @guildId' : '';
    const rows = this.database
      .prepare(
        `SELECT * FROM announcements
         WHERE event_time IS NOT NULL
           AND reminder_sent = 0
           AND status = 'approved'
           AND datetime(event_time) BETWEEN datetime(@nowIso) AND datetime(@untilIso)
           ${guildClause}`,
      )
      .all({ nowIso, untilIso, guildId }) as AnnouncementRow[];
    return rows.map((row) => this.withLinks(row)!);
  }

  markReminderSent(guildId: string, id: number): boolean {
    return (
      this.database
        .prepare(
          `UPDATE announcements
           SET reminder_sent = 1
           WHERE guild_id = ? AND id = ? AND reminder_sent = 0`,
        )
        .run(guildId, id).changes === 1
    );
  }

  forDigest(guildId: string, startIso: string, endIso: string): AnnouncementRow[] {
    const rows = this.database
      .prepare(
        `SELECT * FROM announcements
         WHERE guild_id = ?
           AND status = 'approved'
           AND datetime(created_at) BETWEEN datetime(?) AND datetime(?)
         ORDER BY created_at DESC
         LIMIT 50`,
      )
      .all(guildId, startIso, endIso) as AnnouncementRow[];
    return rows.map((row) => this.withLinks(row)!);
  }

  private withLinks(row: AnnouncementRow | undefined): AnnouncementRow | undefined {
    if (!row) return undefined;
    row.links = this.database
      .prepare(
        'SELECT label, url FROM announcement_links WHERE announcement_id = ? ORDER BY position',
      )
      .all(row.id) as AnnouncementLink[];
    return row;
  }

  private replaceLinks(announcementId: number, links: AnnouncementLink[]): void {
    this.database
      .prepare('DELETE FROM announcement_links WHERE announcement_id = ?')
      .run(announcementId);
    const insert = this.database.prepare(
      'INSERT INTO announcement_links (announcement_id, label, url, position) VALUES (?, ?, ?, ?)',
    );
    links.forEach((link, position) => insert.run(announcementId, link.label, link.url, position));
  }
}
