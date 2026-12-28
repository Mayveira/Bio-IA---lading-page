CREATE TABLE intelligence_lab_history (
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  scenario_version TEXT NOT NULL,
  case_id TEXT NOT NULL,
  option_id TEXT NOT NULL,
  simulated_at INTEGER NOT NULL,
  PRIMARY KEY (account_id,scenario_version,case_id,option_id)
) WITHOUT ROWID;
