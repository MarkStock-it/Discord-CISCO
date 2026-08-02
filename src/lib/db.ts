import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbPath = path.resolve(__dirname, '../../data/dcism-helper.sqlite');
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      raw_overview TEXT NOT NULL,
      summary TEXT NOT NULL,
      ppt_link TEXT,
      fb_link TEXT,
      channel_id TEXT NOT NULL,
      message_id TEXT NOT NULL DEFAULT '',
      event_time DATETIME,
      target_role_id TEXT,
      status TEXT NOT NULL DEFAULT 'approved',
      reminder_sent BOOLEAN NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      announcement_id INTEGER,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      anonymous BOOLEAN NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (announcement_id) REFERENCES announcements(id)
    );

    CREATE TABLE IF NOT EXISTS dm_sessions (
      user_id TEXT PRIMARY KEY,
      announcement_id INTEGER NOT NULL,
      last_active DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (announcement_id) REFERENCES announcements(id)
    );

    CREATE TABLE IF NOT EXISTS rsvps (
      announcement_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'going',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (announcement_id, user_id),
      FOREIGN KEY (announcement_id) REFERENCES announcements(id)
    );

    CREATE TABLE IF NOT EXISTS digest_subscribers (
      user_id TEXT PRIMARY KEY,
      subscribed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

initDb();

export function getDb() {
  return db;
}

export function createAnnouncement(
  title: string,
  rawOverview: string,
  summary: string,
  pptLink: string | null,
  fbLink: string | null,
  channelId: string,
  eventTime: string | null = null,
  targetRoleId: string | null = null,
  status: string = 'approved',
) {
  const stmt = db.prepare(`
    INSERT INTO announcements (title, raw_overview, summary, ppt_link, fb_link, channel_id, event_time, target_role_id, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  return stmt.run(title, rawOverview, summary, pptLink, fbLink, channelId, eventTime, targetRoleId, status).lastInsertRowid as number;
}

export function updateAnnouncementMessageId(id: number, messageId: string) {
  const stmt = db.prepare(`
    UPDATE announcements
    SET message_id = ?
    WHERE id = ?
  `);
  return stmt.run(messageId, id);
}

export function getAnnouncementByMessageId(messageId: string) {
  const stmt = db.prepare(`
    SELECT * FROM announcements
    WHERE message_id = ?
  `);
  return stmt.get(messageId) as any;
}

export function getAnnouncementById(id: number) {
  const stmt = db.prepare(`
    SELECT * FROM announcements
    WHERE id = ?
  `);
  return stmt.get(id) as any;
}

export function addFeedback(announcementId: number | null, userId: string, content: string, anonymous: boolean = false) {
  const stmt = db.prepare(`
    INSERT INTO feedback (announcement_id, user_id, content, anonymous)
    VALUES (?, ?, ?, ?)
  `);
  return stmt.run(announcementId, userId, content, anonymous ? 1 : 0);
}

export function upsertDmSession(userId: string, announcementId: number) {
  const stmt = db.prepare(`
    INSERT INTO dm_sessions (user_id, announcement_id, last_active)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      announcement_id = excluded.announcement_id,
      last_active = CURRENT_TIMESTAMP
  `);
  return stmt.run(userId, announcementId);
}

export function getDmSession(userId: string) {
  const stmt = db.prepare(`
    SELECT * FROM dm_sessions
    WHERE user_id = ?
  `);
  return stmt.get(userId) as any;
}

export function updateDmSessionLastActive(userId: string) {
  const stmt = db.prepare(`
    UPDATE dm_sessions
    SET last_active = CURRENT_TIMESTAMP
    WHERE user_id = ?
  `);
  return stmt.run(userId);
}

export function getActiveDmSession(userId: string) {
  const stmt = db.prepare(`
    SELECT * FROM dm_sessions
    WHERE user_id = ? AND datetime(last_active) >= datetime('now', '-24 hours')
  `);
  return stmt.get(userId) as any;
}

export function addRsvp(announcementId: number, userId: string) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO rsvps (announcement_id, user_id)
    VALUES (?, ?)
  `);
  return stmt.run(announcementId, userId);
}

export function removeRsvp(announcementId: number, userId: string) {
  const stmt = db.prepare(`
    DELETE FROM rsvps WHERE announcement_id = ? AND user_id = ?
  `);
  return stmt.run(announcementId, userId);
}

export function getRsvpsForAnnouncement(announcementId: number) {
  const stmt = db.prepare(`
    SELECT user_id FROM rsvps WHERE announcement_id = ?
  `);
  return stmt.all(announcementId) as Array<{ user_id: string }>;
}

export function getAnnouncementsForReminder() {
  const stmt = db.prepare(`
    SELECT * FROM announcements
    WHERE event_time IS NOT NULL
      AND reminder_sent = 0
      AND datetime(event_time) BETWEEN datetime('now') AND datetime('now', '+2 hours')
  `);
  return stmt.all() as any[];
}

export function markReminderSent(id: number) {
  const stmt = db.prepare(`
    UPDATE announcements SET reminder_sent = 1 WHERE id = ?
  `);
  return stmt.run(id);
}

export function toggleDigestSubscription(userId: string) {
  const existing = db.prepare('SELECT 1 FROM digest_subscribers WHERE user_id = ?').get(userId);
  if (existing) {
    return db.prepare('DELETE FROM digest_subscribers WHERE user_id = ?').run(userId);
  }
  return db.prepare('INSERT INTO digest_subscribers (user_id) VALUES (?)').run(userId);
}

export function getDigestSubscribers() {
  const stmt = db.prepare(`SELECT user_id FROM digest_subscribers`);
  return stmt.all() as Array<{ user_id: string }>;
}

export function getAnnouncementsForDigest(startDate: string, endDate: string) {
  const stmt = db.prepare(`
    SELECT id, title, summary, created_at FROM announcements
    WHERE datetime(created_at) BETWEEN datetime(?) AND datetime(?)
    ORDER BY created_at DESC
  `);
  return stmt.all(startDate, endDate) as Array<{ id: number; title: string; summary: string; created_at: string }>;
}

export function updateAnnouncementDetails(
  id: number,
  title: string,
  rawOverview: string,
  summary: string,
  pptLink: string | null,
  fbLink: string | null,
  eventTime: string | null,
  targetRoleId: string | null,
) {
  const stmt = db.prepare(`
    UPDATE announcements
    SET title = ?, raw_overview = ?, summary = ?, ppt_link = ?, fb_link = ?, event_time = ?, target_role_id = ?
    WHERE id = ?
  `);
  return stmt.run(title, rawOverview, summary, pptLink, fbLink, eventTime, targetRoleId, id);
}

export function deleteAnnouncement(id: number) {
  const stmt = db.prepare('DELETE FROM announcements WHERE id = ?');
  return stmt.run(id);
}

export function findAnnouncements(query: string) {
  const stmt = db.prepare(`
    SELECT id, title, summary, message_id, channel_id FROM announcements
    WHERE title LIKE ? OR summary LIKE ?
    ORDER BY created_at DESC
    LIMIT 5
  `);
  return stmt.all(`%${query}%`, `%${query}%`) as Array<{ id: number; title: string; summary: string; message_id: string; channel_id: string }>;
}

export function updateAnnouncementStatus(id: number, status: string) {
  const stmt = db.prepare(`UPDATE announcements SET status = ? WHERE id = ?`);
  return stmt.run(status, id);
}

export function updateAnnouncementMessage(id: number, messageId: string) {
  const stmt = db.prepare(`UPDATE announcements SET message_id = ? WHERE id = ?`);
  return stmt.run(messageId, id);
}
