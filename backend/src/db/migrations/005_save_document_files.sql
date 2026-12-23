BEGIN;

ALTER TABLE user_documents
  ADD COLUMN IF NOT EXISTS file_data BYTEA,
  ADD COLUMN IF NOT EXISTS mime_type VARCHAR(30)
    CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  ALTER COLUMN file_url DROP NOT NULL;

ALTER TABLE company_documents
  ADD COLUMN IF NOT EXISTS file_data BYTEA,
  ADD COLUMN IF NOT EXISTS mime_type VARCHAR(30)
    CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  ALTER COLUMN file_url DROP NOT NULL;

COMMIT;
