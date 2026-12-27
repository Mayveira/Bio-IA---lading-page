ALTER TABLE orders ADD COLUMN gift_recipient TEXT;
ALTER TABLE orders ADD COLUMN gift_email TEXT;
ALTER TABLE orders ADD COLUMN gift_message TEXT;
ALTER TABLE orders ADD COLUMN gift_serial TEXT;
CREATE UNIQUE INDEX orders_gift_serial ON orders(gift_serial) WHERE gift_serial IS NOT NULL;
