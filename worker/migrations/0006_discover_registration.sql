ALTER TABLE discover_leads ADD COLUMN contact_allowed INTEGER NOT NULL DEFAULT 1 CHECK (contact_allowed IN (0,1));
