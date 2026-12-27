CREATE TABLE intelligence_consulting_initiative (
  account_id TEXT NOT NULL REFERENCES member_accounts(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  phase_id TEXT NOT NULL,
  title TEXT NOT NULL,
  owner TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('high','medium','low')),
  due_date TEXT NOT NULL,
  risk TEXT NOT NULL,
  deliverable TEXT NOT NULL,
  acceptance TEXT NOT NULL,
  evidence TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('planned','active','complete','archived')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  PRIMARY KEY (account_id,id)
) WITHOUT ROWID;
