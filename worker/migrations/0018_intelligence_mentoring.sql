CREATE TABLE intelligence_mentoring_plan (
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  plan_version TEXT NOT NULL,
  competency_id TEXT NOT NULL,
  confidence TEXT NOT NULL CHECK (confidence IN ('learning','practicing','leading')),
  goal TEXT NOT NULL CHECK (length(trim(goal)) BETWEEN 10 AND 400),
  stage TEXT NOT NULL CHECK (stage IN ('planned','practicing','reviewed')),
  reflection TEXT NOT NULL CHECK (length(reflection) <= 500),
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated_at INTEGER NOT NULL,
  CHECK (stage <> 'reviewed' OR length(trim(reflection)) >= 10),
  PRIMARY KEY (account_id, plan_version)
) WITHOUT ROWID;
