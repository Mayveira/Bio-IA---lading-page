ALTER TABLE orders ADD COLUMN beneficiary TEXT
  CHECK (beneficiary IS NULL OR (product = 'biologia-da-ia-digital' AND beneficiary IN ('abrace', 'casa-azul-felipe-augusto', 'casa-de-ismael')));
