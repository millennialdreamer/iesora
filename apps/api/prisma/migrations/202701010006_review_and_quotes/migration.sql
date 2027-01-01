-- Committed separately so PostgreSQL can use these labels in partial indexes.
ALTER TYPE "application_status" ADD VALUE 'reviewing';
ALTER TYPE "application_status" ADD VALUE 'needs_info';
ALTER TABLE contract_applications
  ADD COLUMN fee_snapshot jsonb,
  ADD COLUMN supplement text;
ALTER TABLE messages ADD COLUMN quote jsonb;
CREATE INDEX quotes_per_thread ON messages(thread_id,created_at DESC) WHERE quote IS NOT NULL;
