CREATE TABLE intelligence_knowledge_document (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  publisher TEXT NOT NULL,
  dimension TEXT NOT NULL CHECK (dimension IN ('base','intelligence','organization')),
  content TEXT NOT NULL,
  audience TEXT NOT NULL CHECK (audience IN ('member','admin')),
  status TEXT NOT NULL CHECK (status IN ('draft','published','archived')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated_at INTEGER NOT NULL,
  editor_id TEXT REFERENCES member_accounts(id) ON DELETE SET NULL
);
CREATE TABLE intelligence_knowledge_revision (
  document_id TEXT NOT NULL REFERENCES intelligence_knowledge_document(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  title TEXT NOT NULL,
  publisher TEXT NOT NULL,
  dimension TEXT NOT NULL,
  content TEXT NOT NULL,
  audience TEXT NOT NULL,
  status TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  editor_id TEXT REFERENCES member_accounts(id) ON DELETE SET NULL,
  PRIMARY KEY (document_id,revision)
) WITHOUT ROWID;

CREATE TRIGGER intelligence_knowledge_on_insert AFTER INSERT ON intelligence_knowledge_document BEGIN
  INSERT INTO intelligence_knowledge_revision VALUES
    (NEW.id,NEW.revision,NEW.title,NEW.publisher,NEW.dimension,NEW.content,NEW.audience,NEW.status,NEW.updated_at,NEW.editor_id);
END;

CREATE TRIGGER intelligence_knowledge_on_update AFTER UPDATE ON intelligence_knowledge_document BEGIN
  INSERT INTO intelligence_knowledge_revision VALUES
    (NEW.id,NEW.revision,NEW.title,NEW.publisher,NEW.dimension,NEW.content,NEW.audience,NEW.status,NEW.updated_at,NEW.editor_id);
END;
