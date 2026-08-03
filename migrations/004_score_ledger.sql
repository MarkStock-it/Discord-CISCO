CREATE TABLE IF NOT EXISTS score_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount BETWEEN -1000000 AND 1000000),
  reason TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT,
  moderator_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_score_ledger_guild_user
  ON score_ledger (guild_id, user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_score_ledger_challenge_award
  ON score_ledger (guild_id, user_id, source_type, source_id)
  WHERE source_type = 'challenge';
