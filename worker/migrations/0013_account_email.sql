ALTER TABLE member_accounts ADD COLUMN verified_at INTEGER;
CREATE TABLE member_email_actions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify-email','reset-password')),
  expires_at INTEGER NOT NULL,
  UNIQUE (account_id, purpose)
);
CREATE INDEX member_email_actions_expiry ON member_email_actions(expires_at);
