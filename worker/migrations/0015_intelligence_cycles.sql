CREATE TABLE intelligence_demo_cycles (
  sequence INTEGER PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  scenario_version TEXT NOT NULL,
  cycle_id TEXT NOT NULL,
  questionnaire_version TEXT NOT NULL,
  scoring_version TEXT NOT NULL,
  answers TEXT NOT NULL,
  result TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (account_id, scenario_version, cycle_id)
);

CREATE INDEX intelligence_demo_cycles_recent
ON intelligence_demo_cycles(account_id, scenario_version, sequence DESC);
