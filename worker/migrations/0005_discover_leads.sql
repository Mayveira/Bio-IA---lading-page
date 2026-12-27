CREATE TABLE IF NOT EXISTS discover_leads (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  whatsapp TEXT,
  consent_version TEXT NOT NULL,
  consent_at INTEGER NOT NULL
);
