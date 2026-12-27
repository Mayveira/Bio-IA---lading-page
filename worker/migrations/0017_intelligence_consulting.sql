CREATE TABLE intelligence_consulting_draft (
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  scenario_version TEXT NOT NULL,
  phase_id TEXT NOT NULL,
  objective TEXT NOT NULL CHECK (length(trim(objective)) BETWEEN 10 AND 500),
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, scenario_version)
) WITHOUT ROWID;
