ALTER TABLE announcements ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';
ALTER TABLE feedback ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';
ALTER TABLE dm_sessions ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';
ALTER TABLE rsvps ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';
ALTER TABLE digest_subscribers ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';
ALTER TABLE challenges ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';
ALTER TABLE challenge_submissions ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';
ALTER TABLE scores ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';
ALTER TABLE monthly_archive ADD COLUMN guild_id TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_announcements_guild_created
  ON announcements (guild_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_guild_status_event
  ON announcements (guild_id, status, event_time);
CREATE INDEX IF NOT EXISTS idx_feedback_guild_status
  ON feedback (guild_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rsvps_guild_announcement
  ON rsvps (guild_id, announcement_id);
CREATE INDEX IF NOT EXISTS idx_challenges_guild_created
  ON challenges (guild_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scores_guild_points
  ON scores (guild_id, points DESC);
