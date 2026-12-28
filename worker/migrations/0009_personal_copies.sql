ALTER TABLE courtesy_copies ADD COLUMN protection_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN copy_issued_at INTEGER;
