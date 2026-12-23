BEGIN;

CREATE TABLE IF NOT EXISTS uploaded_car_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image BYTEA NOT NULL,
  mime_type VARCHAR(20) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
