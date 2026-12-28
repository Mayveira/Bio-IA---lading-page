CREATE TABLE courtesy_copies (
  id TEXT PRIMARY KEY,
  serial TEXT NOT NULL UNIQUE,
  recipient TEXT NOT NULL,
  email TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  object_key TEXT NOT NULL,
  issuer TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  token_hash TEXT NOT NULL UNIQUE,
  revoked_at INTEGER
);
