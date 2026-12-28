CREATE TABLE intelligence_academy_completion (
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  trail_version TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  completed_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, trail_version, lesson_id)
) WITHOUT ROWID;
