ALTER TABLE intelligence_consulting_initiative ADD COLUMN approver TEXT NOT NULL DEFAULT '';
ALTER TABLE intelligence_consulting_initiative ADD COLUMN consulted TEXT NOT NULL DEFAULT '';
ALTER TABLE intelligence_consulting_initiative ADD COLUMN informed TEXT NOT NULL DEFAULT '';
ALTER TABLE intelligence_consulting_initiative ADD COLUMN metric TEXT NOT NULL DEFAULT '';
ALTER TABLE intelligence_consulting_initiative ADD COLUMN target REAL;
ALTER TABLE intelligence_consulting_initiative ADD COLUMN measured REAL;
ALTER TABLE intelligence_consulting_initiative ADD COLUMN measured_on TEXT NOT NULL DEFAULT '';
