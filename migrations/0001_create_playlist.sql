CREATE TABLE IF NOT EXISTS playlist_tracks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'youtube',
  video_id TEXT,
  playlist_id TEXT,
  embed_url TEXT,
  thumbnail TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_playlist_position
  ON playlist_tracks(position ASC, created_at DESC);

INSERT OR IGNORE INTO playlist_tracks (
  id, title, artist, note, url, type, video_id, playlist_id, embed_url, thumbnail, position
) VALUES
  (
    'track-blue-velvet',
    'Blue Velvet',
    'Bobby Vinton',
    'Slow Club 무대 커튼 뒤로 가장 먼저 흐르는 테마 곡',
    'https://www.youtube.com/watch?v=4Dwqxs6mEFg',
    'youtube',
    '4Dwqxs6mEFg',
    NULL,
    'https://www.youtube.com/embed/4Dwqxs6mEFg?autoplay=1&rel=0',
    'https://i.ytimg.com/vi/4Dwqxs6mEFg/hqdefault.jpg',
    0
  ),
  (
    'track-in-dreams',
    'In Dreams',
    'Roy Orbison',
    '심야 드라이브와 린치적 누아르의 정수를 담은 발라드',
    'https://www.youtube.com/watch?v=6tEdYQozrM8',
    'youtube',
    '6tEdYQozrM8',
    NULL,
    'https://www.youtube.com/embed/6tEdYQozrM8?autoplay=1&rel=0',
    'https://i.ytimg.com/vi/6tEdYQozrM8/hqdefault.jpg',
    1
  ),
  (
    'track-falling',
    'Falling',
    'Julee Cruise',
    '안개 낀 새벽 숲과 푸른 조명 아래 어울리는 드림팝',
    'https://www.youtube.com/watch?v=EIUeZ4OqLXU',
    'youtube',
    'EIUeZ4OqLXU',
    NULL,
    'https://www.youtube.com/embed/EIUeZ4OqLXU?autoplay=1&rel=0',
    'https://i.ytimg.com/vi/EIUeZ4OqLXU/hqdefault.jpg',
    2
  );
