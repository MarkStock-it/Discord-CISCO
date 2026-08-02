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
db.pragma('foreign_keys = ON');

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

    CREATE TABLE IF NOT EXISTS challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question TEXT NOT NULL,
      expected_approach TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      topic TEXT NOT NULL,
      posted_channel_id TEXT,
      posted_message_id TEXT,
      first_blood_user_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS challenge_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      challenge_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      answer_text TEXT NOT NULL,
      is_correct INTEGER NOT NULL,
      points_awarded INTEGER NOT NULL DEFAULT 0,
      submitted_at TEXT NOT NULL,
      UNIQUE(challenge_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS scores (
      user_id TEXT PRIMARY KEY,
      points INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0,
      last_solved_date TEXT
    );

    CREATE TABLE IF NOT EXISTS monthly_archive (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      user_id TEXT NOT NULL,
      points INTEGER NOT NULL,
      rank INTEGER NOT NULL,
      archived_at TEXT NOT NULL
    );
  `);
}

initDb();

export function getDb() {
  return db;
}

export function insertChallenge(c: {
  question: string; expectedApproach: string; difficulty: string; topic: string;
}) {
  const stmt = db.prepare(`
    INSERT INTO challenges (question, expected_approach, difficulty, topic, created_at)
    VALUES (@question, @expectedApproach, @difficulty, @topic, @createdAt)
  `);
  const info = stmt.run({ ...c, createdAt: new Date().toISOString() });
  return info.lastInsertRowid as number;
}

export function setChallengePosted(id: number, channelId: string, messageId: string) {
  db.prepare(`UPDATE challenges SET posted_channel_id = ?, posted_message_id = ? WHERE id = ?`)
    .run(channelId, messageId, id);
}

interface ChallengeRow {
  id: number;
  question: string;
  expected_approach: string;
  difficulty: string;
  topic: string;
  posted_channel_id: string | null;
  posted_message_id: string | null;
  first_blood_user_id: string | null;
  created_at: string;
}

interface AnnouncementRow {
  id: number;
  title: string;
  raw_overview: string;
  summary: string;
  ppt_link: string | null;
  fb_link: string | null;
  channel_id: string;
  message_id: string;
  event_time: string | null;
  target_role_id: string | null;
  status: string;
  reminder_sent: number;
  created_at: string;
}

export function getChallenge(id: number) {
  return db.prepare(`SELECT * FROM challenges WHERE id = ?`).get(id) as ChallengeRow | undefined;
}

export function getLatestChallenge() {
  return db.prepare(`SELECT * FROM challenges ORDER BY id DESC LIMIT 1`).get() as ChallengeRow | undefined;
}

export function getRecentTopics(days = 7) {
  const rows = db.prepare(`
    SELECT DISTINCT topic FROM challenges
    WHERE created_at >= datetime('now', ?)
  `).all(`-${days} days`) as Array<{ topic: string }>;
  return rows.map((row) => row.topic);
}

export function hasSubmitted(challengeId: number, userId: string) {
  return !!db.prepare(`
    SELECT 1 FROM challenge_submissions WHERE challenge_id = ? AND user_id = ?
  `).get(challengeId, userId);
}

export function insertSubmission(s: {
  challengeId: number; userId: string; answerText: string; isCorrect: boolean; points: number;
}) {
  db.prepare(`
    INSERT INTO challenge_submissions (challenge_id, user_id, answer_text, is_correct, points_awarded, submitted_at)
    VALUES (@challengeId, @userId, @answerText, @isCorrect, @points, @submittedAt)
  `).run({ ...s, isCorrect: s.isCorrect ? 1 : 0, submittedAt: new Date().toISOString() });
}

export function markFirstBlood(challengeId: number, userId: string) {
  db.prepare(`UPDATE challenges SET first_blood_user_id = ? WHERE id = ? AND first_blood_user_id IS NULL`)
    .run(userId, challengeId);
}

export function getScore(userId: string) {
  return db.prepare(`SELECT * FROM scores WHERE user_id = ?`).get(userId) as
    { user_id: string; points: number; streak: number; last_solved_date: string | null } | undefined;
}

export function upsertScoreOnCorrectSolve(userId: string, pointsToAdd: number) {
  const today = new Date().toISOString().slice(0, 10);
  const existing = getScore(userId);

  if (!existing) {
    db.prepare(`
      INSERT INTO scores (user_id, points, streak, last_solved_date) VALUES (?, ?, 1, ?)
    `).run(userId, pointsToAdd, today);
    return { streak: 1 };
  }

  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const streakContinues = existing.last_solved_date === yesterday;
  const newStreak = streakContinues ? existing.streak + 1 : 1;

  db.prepare(`
    UPDATE scores SET points = points + ?, streak = ?, last_solved_date = ? WHERE user_id = ?
  `).run(pointsToAdd, newStreak, today, userId);

  return { streak: newStreak };
}

export function getLeaderboard(limit = 10) {
  return db.prepare(`SELECT * FROM scores ORDER BY points DESC LIMIT ?`).all(limit) as
    { user_id: string; points: number; streak: number }[];
}

export function archiveAndResetMonth() {
  const month = new Date().toISOString().slice(0, 7);
  const top = db.prepare(`SELECT * FROM scores ORDER BY points DESC`).all() as
    { user_id: string; points: number }[];

  const insert = db.prepare(`
    INSERT INTO monthly_archive (month, user_id, points, rank, archived_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  top.forEach((row, i) => insert.run(month, row.user_id, row.points, i + 1, now));

  db.prepare(`UPDATE scores SET points = 0, streak = 0, last_solved_date = NULL`).run();

  return top.slice(0, 3);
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
  return stmt.get(messageId) as AnnouncementRow | undefined;
}

export function getAnnouncementById(id: number) {
  const stmt = db.prepare(`
    SELECT * FROM announcements
    WHERE id = ?
  `);
  return stmt.get(id) as AnnouncementRow | undefined;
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
  return stmt.get(userId) as { user_id: string; announcement_id: number; last_active: string } | undefined;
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
  return stmt.get(userId) as { user_id: string; announcement_id: number; last_active: string } | undefined;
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
  return stmt.all() as AnnouncementRow[];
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
  const deleteRelated = db.transaction(() => {
    db.prepare('DELETE FROM feedback WHERE announcement_id = ?').run(id);
    db.prepare('DELETE FROM dm_sessions WHERE announcement_id = ?').run(id);
    db.prepare('DELETE FROM rsvps WHERE announcement_id = ?').run(id);
    db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  });

  return deleteRelated();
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
