CREATE TABLE intelligence_mentoring_simulation (
  sequence INTEGER PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  simulation_version TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  scenario_id TEXT NOT NULL,
  option_id TEXT NOT NULL,
  completed_at INTEGER NOT NULL,
  UNIQUE (account_id, simulation_version, attempt_id)
);
CREATE INDEX intelligence_mentoring_simulation_recent
ON intelligence_mentoring_simulation(account_id, simulation_version, scenario_id, sequence DESC);
