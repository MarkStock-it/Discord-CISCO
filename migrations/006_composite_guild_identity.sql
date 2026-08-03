CREATE TABLE IF NOT EXISTS guild_scores (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  last_solved_date TEXT,
  PRIMARY KEY (guild_id, user_id)
);

INSERT OR IGNORE INTO guild_scores (guild_id, user_id, points, streak, last_solved_date)
SELECT guild_id, user_id, points, streak, last_solved_date FROM scores;

CREATE INDEX IF NOT EXISTS idx_guild_scores_points
  ON guild_scores (guild_id, points DESC);

CREATE TABLE IF NOT EXISTS guild_digest_subscribers (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  subscribed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (guild_id, user_id)
);

INSERT OR IGNORE INTO guild_digest_subscribers (guild_id, user_id, subscribed_at)
SELECT guild_id, user_id, subscribed_at FROM digest_subscribers;

CREATE TABLE IF NOT EXISTS guild_dm_sessions (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  announcement_id INTEGER NOT NULL,
  last_active TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (guild_id, user_id),
  FOREIGN KEY (announcement_id) REFERENCES announcements(id)
);

INSERT OR IGNORE INTO guild_dm_sessions (guild_id, user_id, announcement_id, last_active)
SELECT guild_id, user_id, announcement_id, last_active FROM dm_sessions;
