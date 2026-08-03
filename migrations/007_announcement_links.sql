CREATE TABLE IF NOT EXISTS announcement_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  announcement_id INTEGER NOT NULL,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  position INTEGER NOT NULL,
  FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  UNIQUE (announcement_id, position)
);

CREATE INDEX IF NOT EXISTS idx_announcement_links_announcement
  ON announcement_links (announcement_id, position);

INSERT INTO announcement_links (announcement_id, label, url, position)
SELECT id, 'PPT', ppt_link, 0
FROM announcements
WHERE ppt_link IS NOT NULL AND trim(ppt_link) <> '';

INSERT INTO announcement_links (announcement_id, label, url, position)
SELECT id, 'Facebook', fb_link,
       CASE WHEN ppt_link IS NOT NULL AND trim(ppt_link) <> '' THEN 1 ELSE 0 END
FROM announcements
WHERE fb_link IS NOT NULL AND trim(fb_link) <> '';

ALTER TABLE announcements DROP COLUMN ppt_link;
ALTER TABLE announcements DROP COLUMN fb_link;
