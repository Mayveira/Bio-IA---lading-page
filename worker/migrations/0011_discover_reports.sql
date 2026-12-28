CREATE TABLE discover_reports (
  id TEXT PRIMARY KEY,
  grant_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  track TEXT NOT NULL,
  questionnaire_version TEXT NOT NULL,
  privacy_version TEXT NOT NULL,
  answers TEXT NOT NULL,
  scores TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  updated_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  provider_id TEXT
);
CREATE INDEX discover_reports_pending ON discover_reports(status,updated_at);
