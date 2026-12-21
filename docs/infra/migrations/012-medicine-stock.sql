BEGIN;
CREATE TABLE IF NOT EXISTS medicine_batch (
  batch_id VARCHAR(40) NOT NULL,
  organization_party_id VARCHAR(40),
  service_id VARCHAR(40),
  batch_number VARCHAR(63),
  batch_key VARCHAR(63),
  expiry_date DATE,
  unit VARCHAR(63),
  opening_quantity NUMERIC(26,6),
  on_hand NUMERIC(26,6),
  created_at TIMESTAMP WITHOUT TIME ZONE,
  last_updated_stamp TIMESTAMP WITHOUT TIME ZONE,
  CONSTRAINT pk_medicine_batch PRIMARY KEY (batch_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idea_med_batch ON medicine_batch (organization_party_id,service_id,batch_key);
CREATE TABLE IF NOT EXISTS medicine_stock_movement (
  movement_id VARCHAR(40) NOT NULL,
  organization_party_id VARCHAR(40),
  batch_id VARCHAR(40),
  service_id VARCHAR(40),
  invoice_id VARCHAR(40),
  invoice_line_id VARCHAR(40),
  movement_type VARCHAR(63),
  quantity NUMERIC(26,6),
  reverses_movement_id VARCHAR(40),
  created_at TIMESTAMP WITHOUT TIME ZONE,
  created_by VARCHAR(40),
  last_updated_stamp TIMESTAMP WITHOUT TIME ZONE,
  CONSTRAINT pk_medicine_stock_movement PRIMARY KEY (movement_id)
);
CREATE INDEX IF NOT EXISTS idea_med_move_batch ON medicine_stock_movement (organization_party_id,batch_id);
CREATE INDEX IF NOT EXISTS idea_med_move_inv ON medicine_stock_movement (organization_party_id,invoice_id);
CREATE UNIQUE INDEX IF NOT EXISTS idea_med_move_reverse ON medicine_stock_movement (organization_party_id,reverses_movement_id);
COMMIT;
