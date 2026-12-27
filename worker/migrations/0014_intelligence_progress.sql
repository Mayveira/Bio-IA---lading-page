CREATE TABLE intelligence_demo_progress (
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  scenario_version TEXT NOT NULL,
  phase_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','active','complete')),
  evidence TEXT NOT NULL CHECK (length(evidence) <= 600),
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated_at INTEGER NOT NULL,
  CHECK (status <> 'complete' OR length(trim(evidence)) > 0),
  PRIMARY KEY (account_id, scenario_version, phase_id)
) WITHOUT ROWID;
