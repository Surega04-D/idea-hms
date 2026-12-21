BEGIN;
CREATE TABLE IF NOT EXISTS queue_entry (
  queue_entry_id VARCHAR(40) NOT NULL,
  organization_party_id VARCHAR(40),
  patient_id VARCHAR(40),
  queue_date DATE,
  token_number NUMERIC(20,0),
  arrival_type VARCHAR(63),
  appointment_id VARCHAR(40),
  status VARCHAR(63),
  arrived_at TIMESTAMP WITHOUT TIME ZONE,
  called_at TIMESTAMP WITHOUT TIME ZONE,
  finished_at TIMESTAMP WITHOUT TIME ZONE,
  last_updated_stamp TIMESTAMP WITHOUT TIME ZONE,
  CONSTRAINT pk_queue_entry PRIMARY KEY (queue_entry_id)
);
ALTER TABLE queue_entry ADD COLUMN IF NOT EXISTS arrival_type VARCHAR(63);
ALTER TABLE queue_entry ADD COLUMN IF NOT EXISTS appointment_id VARCHAR(40);
CREATE UNIQUE INDEX IF NOT EXISTS idea_queue_token ON queue_entry (organization_party_id,queue_date,token_number);
CREATE INDEX IF NOT EXISTS idea_queue_day ON queue_entry (organization_party_id,queue_date,status);
COMMIT;
