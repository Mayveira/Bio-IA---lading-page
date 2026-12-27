CREATE TABLE intelligence_consulting_review (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  initiative_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  requested_at INTEGER NOT NULL,
  decision TEXT CHECK (decision IN ('approved','changes')),
  comment TEXT,
  reviewer_id TEXT REFERENCES member_accounts(id) ON DELETE SET NULL,
  reviewed_at INTEGER,
  UNIQUE (account_id, initiative_id, revision),
  FOREIGN KEY (account_id, initiative_id, revision)
    REFERENCES intelligence_consulting_measurement(account_id, initiative_id, revision) ON DELETE CASCADE
);
CREATE INDEX intelligence_consulting_review_queue ON intelligence_consulting_review(decision, requested_at, id);
