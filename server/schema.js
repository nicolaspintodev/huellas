'use strict'

const DDL = [
  // users
  `CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT COLLATE NOCASE UNIQUE,
  password_hash TEXT,
  whatsapp_phone TEXT,
  is_blocked INTEGER NOT NULL DEFAULT 0 CHECK (is_blocked IN (0, 1)),
  created_at INTEGER NOT NULL,
  CHECK ((email IS NULL AND password_hash IS NULL) OR (email IS NOT NULL AND password_hash IS NOT NULL)),
  CHECK (email IS NULL OR whatsapp_phone IS NOT NULL)
)`,
  // sessions
  `CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at)`,
  // password_resets
  `CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
)`,
  // posts
  `CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('lost', 'seen', 'found')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved', 'expired', 'paused', 'hidden_mod')),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pet_name TEXT,
  description TEXT,
  reward_text TEXT,
  resolution_note TEXT,
  happened_at INTEGER NOT NULL,
  size TEXT NOT NULL DEFAULT 'unknown' CHECK (size IN ('small', 'medium', 'large', 'unknown')),
  pattern TEXT NOT NULL DEFAULT 'unknown' CHECK (pattern IN ('solid', 'spotted', 'brindle', 'bicolor', 'merle', 'unknown')),
  coat_length TEXT NOT NULL DEFAULT 'unknown' CHECK (coat_length IN ('short', 'medium', 'long', 'wire', 'unknown')),
  sex TEXT NOT NULL DEFAULT 'unknown' CHECK (sex IN ('male', 'female', 'unknown')),
  age_group TEXT NOT NULL DEFAULT 'unknown' CHECK (age_group IN ('puppy', 'adult', 'senior', 'unknown')),
  collar TEXT NOT NULL DEFAULT 'unknown' CHECK (collar IN ('yes', 'no', 'unknown')),
  collar_color TEXT,
  behavior TEXT NOT NULL DEFAULT 'unknown' CHECK (behavior IN ('calm', 'scared', 'skittish', 'injured', 'follows', 'unknown')),
  custody TEXT CHECK ((kind = 'found' AND custody IN ('with_me', 'vet', 'shelter')) OR (kind <> 'found' AND custody IS NULL)),
  lat_exact REAL NOT NULL,
  lng_exact REAL NOT NULL,
  lat_public REAL NOT NULL,
  lng_public REAL NOT NULL,
  radius_meters INTEGER NOT NULL DEFAULT 250,
  neighborhood TEXT,
  address_hint TEXT,
  contact_whatsapp TEXT NOT NULL,
  notify_email TEXT COLLATE NOCASE,
  author_ip_hash TEXT,
  search_text TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL,
  resolved_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_status_kind_exp ON posts(status, kind, expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_kind_status_happened ON posts(kind, status, happened_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_match_geo ON posts(kind, status, lat_exact, lng_exact)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_public_geo ON posts(status, lat_public, lng_public)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_user ON posts(user_id, created_at DESC)`,
  // post_photos
  `CREATE TABLE IF NOT EXISTS post_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  thumb_filename TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE(post_id, position)
)`,
  `CREATE INDEX IF NOT EXISTS idx_post_photos_post ON post_photos(post_id, position)`,
  // breeds
  `CREATE TABLE IF NOT EXISTS breeds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_norm TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS idx_breeds_norm ON breeds(name_norm)`,
  // breed_aliases
  `CREATE TABLE IF NOT EXISTS breed_aliases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  breed_id INTEGER NOT NULL REFERENCES breeds(id) ON DELETE CASCADE,
  alias TEXT NOT NULL,
  alias_norm TEXT NOT NULL,
  UNIQUE(breed_id, alias)
)`,
  `CREATE INDEX IF NOT EXISTS idx_breed_aliases_norm ON breed_aliases(alias_norm)`,
  // post_breeds
  `CREATE TABLE IF NOT EXISTS post_breeds (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  breed_id INTEGER NOT NULL REFERENCES breeds(id),
  PRIMARY KEY (post_id, breed_id)
)`,
  `CREATE INDEX IF NOT EXISTS idx_post_breeds_breed ON post_breeds(breed_id)`,
  // post_colors
  `CREATE TABLE IF NOT EXISTS post_colors (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  color TEXT NOT NULL CHECK (color IN ('black', 'white', 'brown', 'tan', 'golden', 'cream', 'gray', 'red')),
  is_primary INTEGER NOT NULL CHECK (is_primary IN (0, 1)),
  PRIMARY KEY (post_id, color)
)`,
  `CREATE INDEX IF NOT EXISTS idx_post_colors_color ON post_colors(color, is_primary)`,
  // alerts
  `CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  min_score INTEGER NOT NULL DEFAULT 70,
  is_owner INTEGER NOT NULL DEFAULT 0 CHECK (is_owner IN (0, 1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  last_sent_at INTEGER,
  unsubscribe_token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  UNIQUE(post_id, email)
)`,
  `CREATE INDEX IF NOT EXISTS idx_alerts_active ON alerts(active, last_sent_at)`,
  // match_notifications
  `CREATE TABLE IF NOT EXISTS match_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  matched_post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  sent_at INTEGER NOT NULL,
  UNIQUE(alert_id, matched_post_id)
)`,
  // post_flags
  `CREATE TABLE IF NOT EXISTS post_flags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip_hash TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('scam', 'inappropriate', 'not_lost', 'spam', 'other')),
  details TEXT,
  reviewed INTEGER NOT NULL DEFAULT 0 CHECK (reviewed IN (0, 1)),
  created_at INTEGER NOT NULL,
  UNIQUE(post_id, user_id),
  UNIQUE(post_id, ip_hash)
)`,
  // blocked_ips
  `CREATE TABLE IF NOT EXISTS blocked_ips (
  ip_hash TEXT PRIMARY KEY,
  note TEXT,
  created_at INTEGER NOT NULL
)`,
  // geocode_cache
  `CREATE TABLE IF NOT EXISTS geocode_cache (
  query_norm TEXT PRIMARY KEY,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  display_name TEXT NOT NULL,
  created_at INTEGER NOT NULL
)`,
  // FTS5 virtual table
  `CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
  search_text,
  content='posts',
  content_rowid='id',
  tokenize='unicode61 remove_diacritics 2'
)`,
  // FTS5 triggers
  `CREATE TRIGGER IF NOT EXISTS posts_fts_ai AFTER INSERT ON posts BEGIN
  INSERT INTO posts_fts(rowid, search_text) VALUES (new.id, new.search_text);
END`,
  `CREATE TRIGGER IF NOT EXISTS posts_fts_ad AFTER DELETE ON posts BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, search_text) VALUES ('delete', old.id, old.search_text);
END`,
  `CREATE TRIGGER IF NOT EXISTS posts_fts_au AFTER UPDATE ON posts BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, search_text) VALUES ('delete', old.id, old.search_text);
  INSERT INTO posts_fts(rowid, search_text) VALUES (new.id, new.search_text);
END`,
]

function applySchema(db) {
  for (const ddl of DDL) {
    db.exec(ddl)
  }

  // FTS rebuild idempotente: si la cantidad de filas de posts_fts difiere de posts, rebuild
  try {
    const ftsCount = db
      .prepare('SELECT COUNT(*) AS c FROM posts_fts')
      .get().c
    const postsCount = db
      .prepare('SELECT COUNT(*) AS c FROM posts')
      .get().c
    if (ftsCount !== postsCount) {
      const tx = db.transaction(() => {
        db.exec("INSERT INTO posts_fts(posts_fts) VALUES('rebuild')")
      })
      tx()
    }
  } catch {
    // Si la tabla FTS aún está vacía y posts también, no hay nada que hacer
  }
}

module.exports = { applySchema, DDL }
