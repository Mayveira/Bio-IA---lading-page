CREATE TABLE discover_metrics (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  track TEXT NOT NULL,
  step INTEGER NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day,event,track,step)
);

CREATE TABLE discover_marketing_consents (
  email TEXT PRIMARY KEY,
  consent_version TEXT NOT NULL,
  consent_at INTEGER NOT NULL
);

ALTER TABLE orders ADD COLUMN source TEXT CHECK (source IS NULL OR source='discover');
