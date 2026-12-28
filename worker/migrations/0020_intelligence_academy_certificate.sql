CREATE TABLE intelligence_academy_certificate (
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  trail_version TEXT NOT NULL,
  certificate_id TEXT NOT NULL UNIQUE,
  score INTEGER NOT NULL CHECK (score BETWEEN 80 AND 100),
  issued_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, trail_version)
) WITHOUT ROWID;
