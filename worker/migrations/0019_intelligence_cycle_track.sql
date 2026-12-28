ALTER TABLE intelligence_demo_cycles ADD COLUMN track TEXT NOT NULL
  DEFAULT 'organization' CHECK (track IN ('organization','individual'));

CREATE INDEX intelligence_demo_cycles_track_recent
ON intelligence_demo_cycles(account_id, scenario_version, track, sequence DESC);
