BEGIN;
ALTER TABLE clinic ADD COLUMN IF NOT EXISTS pharmacy_enabled CHAR(1) DEFAULT 'Y';
UPDATE clinic SET pharmacy_enabled='Y' WHERE pharmacy_enabled IS NULL;
ALTER TABLE patient ADD COLUMN IF NOT EXISTS health_history_json TEXT;
ALTER TABLE visit ADD COLUMN IF NOT EXISTS queue_entry_id VARCHAR(40);
ALTER TABLE visit ADD COLUMN IF NOT EXISTS health_snapshot_json TEXT;
ALTER TABLE visit ADD COLUMN IF NOT EXISTS treatments_json TEXT;
ALTER TABLE visit ADD COLUMN IF NOT EXISTS medications_json TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idea_visit_queue ON visit(queue_entry_id);
ALTER TABLE invoice ADD COLUMN IF NOT EXISTS prescription_json TEXT;
ALTER TABLE invoice_line ADD COLUMN IF NOT EXISTS source_row_id VARCHAR(40);
ALTER TABLE invoice_line ADD COLUMN IF NOT EXISTS source_row_kind VARCHAR(63);
CREATE TABLE IF NOT EXISTS visit_bill_request (
  visit_id VARCHAR(40) PRIMARY KEY,organization_party_id VARCHAR(40),patient_id VARCHAR(40),
  status VARCHAR(63) DEFAULT 'Ready',invoice_id VARCHAR(40),created_at TIMESTAMP WITHOUT TIME ZONE,last_updated_stamp TIMESTAMP WITHOUT TIME ZONE
);
CREATE INDEX IF NOT EXISTS idea_visit_bill_org ON visit_bill_request(organization_party_id,status);
CREATE TABLE IF NOT EXISTS clinical_attachment (
  attachment_id VARCHAR(40) PRIMARY KEY,organization_party_id VARCHAR(40),patient_id VARCHAR(40),visit_id VARCHAR(40),
  file_name VARCHAR(255),content_type VARCHAR(63),byte_size NUMERIC(20,0),tooth VARCHAR(63),category VARCHAR(63),
  archived CHAR(1) DEFAULT 'N',archive_reason TEXT,created_at TIMESTAMP WITHOUT TIME ZONE,created_by VARCHAR(40),last_updated_stamp TIMESTAMP WITHOUT TIME ZONE
);
CREATE INDEX IF NOT EXISTS idea_clinical_file ON clinical_attachment(organization_party_id,visit_id);
CREATE TABLE IF NOT EXISTS clinical_attachment_data (
  attachment_id VARCHAR(40) PRIMARY KEY,organization_party_id VARCHAR(40),data_base64 TEXT,last_updated_stamp TIMESTAMP WITHOUT TIME ZONE
);
COMMIT;
