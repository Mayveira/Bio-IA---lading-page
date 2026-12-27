CREATE TABLE intelligence_consulting_measurement (
  account_id TEXT NOT NULL,
  initiative_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  metric TEXT NOT NULL,
  target REAL NOT NULL,
  measured REAL NOT NULL,
  measured_on TEXT NOT NULL,
  evidence TEXT NOT NULL,
  PRIMARY KEY (account_id,initiative_id,revision),
  FOREIGN KEY (account_id,initiative_id) REFERENCES intelligence_consulting_initiative(account_id,id) ON DELETE CASCADE
) WITHOUT ROWID;

INSERT INTO intelligence_consulting_measurement
  (account_id,initiative_id,revision,metric,target,measured,measured_on,evidence)
SELECT account_id,id,revision,metric,target,measured,measured_on,evidence
FROM intelligence_consulting_initiative WHERE measured IS NOT NULL AND target IS NOT NULL;

CREATE TRIGGER intelligence_consulting_first_measurement
AFTER INSERT ON intelligence_consulting_initiative
WHEN NEW.measured IS NOT NULL
BEGIN
  INSERT INTO intelligence_consulting_measurement VALUES
    (NEW.account_id,NEW.id,NEW.revision,NEW.metric,NEW.target,NEW.measured,NEW.measured_on,NEW.evidence);
END;

CREATE TRIGGER intelligence_consulting_next_measurement
AFTER UPDATE ON intelligence_consulting_initiative
WHEN NEW.measured IS NOT NULL AND (
  NEW.metric IS NOT OLD.metric OR NEW.measured IS NOT OLD.measured OR
  NEW.measured_on IS NOT OLD.measured_on OR NEW.evidence IS NOT OLD.evidence
)
BEGIN
  INSERT INTO intelligence_consulting_measurement VALUES
    (NEW.account_id,NEW.id,NEW.revision,NEW.metric,NEW.target,NEW.measured,NEW.measured_on,NEW.evidence);
END;
