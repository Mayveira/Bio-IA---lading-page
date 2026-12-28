CREATE TABLE intelligence_mentoring_request (
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  competency_id TEXT NOT NULL,
  objective TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','scheduled','declined','cancelled')),
  requested_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  scheduled_at INTEGER,
  reply TEXT NOT NULL DEFAULT '',
  reviewer_id TEXT REFERENCES member_accounts(id) ON DELETE SET NULL,
  PRIMARY KEY (account_id,id),
  UNIQUE (id)
) WITHOUT ROWID;
CREATE UNIQUE INDEX intelligence_mentoring_one_pending
ON intelligence_mentoring_request(account_id) WHERE status='pending';
CREATE UNIQUE INDEX intelligence_mentoring_one_slot
ON intelligence_mentoring_request(scheduled_at) WHERE status='scheduled';
CREATE INDEX intelligence_mentoring_request_queue
ON intelligence_mentoring_request(status,requested_at,id);
