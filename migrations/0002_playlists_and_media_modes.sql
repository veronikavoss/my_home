CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_playlists_position
  ON playlists(position ASC, created_at ASC);

INSERT OR IGNORE INTO playlists (id, name, position) VALUES
  ('pl-rock', '락', 0),
  ('pl-kpop', '가요', 1);

ALTER TABLE playlist_tracks ADD COLUMN collection_id TEXT;
ALTER TABLE playlist_tracks ADD COLUMN audio_url TEXT;
ALTER TABLE playlist_tracks ADD COLUMN audio_embed_url TEXT;
ALTER TABLE playlist_tracks ADD COLUMN video_url TEXT;
ALTER TABLE playlist_tracks ADD COLUMN video_embed_url TEXT;

CREATE INDEX IF NOT EXISTS idx_playlist_collection
  ON playlist_tracks(collection_id, position ASC, created_at DESC);
