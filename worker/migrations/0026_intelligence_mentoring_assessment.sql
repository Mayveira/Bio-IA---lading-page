CREATE TABLE intelligence_mentoring_assessment (
  sequence INTEGER PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  result TEXT NOT NULL,
  completed_at INTEGER NOT NULL,
  UNIQUE (account_id, version, attempt_id)
);
CREATE INDEX intelligence_mentoring_assessment_recent
ON intelligence_mentoring_assessment(account_id, version, sequence DESC);
