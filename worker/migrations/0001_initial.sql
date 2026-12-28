CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  product TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount > 0),
  method TEXT NOT NULL CHECK(method IN ('pix','card')),
  checkout_id TEXT UNIQUE,
  checkout_url TEXT,
  payment_id TEXT UNIQUE,
  bank_reference TEXT UNIQUE,
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending','paid','canceled','refunded','disputed')),
  delivery_status TEXT NOT NULL DEFAULT 'waiting' CHECK(delivery_status IN ('waiting','queued','sent','failed','revoked')),
  terms_version TEXT NOT NULL,
  privacy_version TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  revision INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX orders_created ON orders(created_at DESC);
CREATE TABLE events (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
CREATE TABLE admin_audit (
  id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  actor TEXT NOT NULL, action TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE deliveries (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','sending','sent','failed','revoked')),
  attempts INTEGER NOT NULL DEFAULT 0, available_at INTEGER NOT NULL,
  accepted_at INTEGER, provider_id TEXT
);
CREATE UNIQUE INDEX open_delivery ON deliveries(order_id) WHERE state IN ('queued','sending');
CREATE INDEX deliveries_queue ON deliveries(state,available_at);
CREATE TABLE interests (
  email TEXT PRIMARY KEY, consent_version TEXT NOT NULL, consent_at INTEGER NOT NULL
);
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX events_expiry ON events(created_at);
CREATE INDEX limits_expiry ON rate_limits(expires_at);
CREATE INDEX orders_delivery_queue ON orders(confirmed_at) WHERE payment_status='paid' AND delivery_status='queued';
CREATE INDEX deliveries_order ON deliveries(order_id);
