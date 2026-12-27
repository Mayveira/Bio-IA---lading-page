CREATE TABLE christmas_invites (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  issuer TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  whatsapp TEXT,
  sent_at INTEGER,
  lease_until INTEGER NOT NULL DEFAULT 0
);
