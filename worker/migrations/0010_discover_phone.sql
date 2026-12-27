CREATE TABLE discover_phone_challenges (
  id TEXT PRIMARY KEY,
  phone_key TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  contact TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  checks INTEGER NOT NULL DEFAULT 0,
  consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX discover_phone_expiry ON discover_phone_challenges(expires_at);
CREATE TABLE discover_attempts (
  id TEXT PRIMARY KEY,
  phone_key TEXT NOT NULL,
  track TEXT NOT NULL CHECK(track IN ('individual','organization')),
  answer_hash TEXT NOT NULL,
  completed_at INTEGER NOT NULL
);
CREATE INDEX discover_attempts_by_phone ON discover_attempts(phone_key,track);
