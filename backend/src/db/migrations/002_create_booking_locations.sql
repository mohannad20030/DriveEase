BEGIN;

CREATE TABLE IF NOT EXISTS booking_locations (
  id SERIAL PRIMARY KEY,
  booking_item_id INTEGER NOT NULL UNIQUE,
  pickup_type VARCHAR(30) NOT NULL,
  pickup_address TEXT,
  delivery_address TEXT,
  delivery_status VARCHAR(30) NOT NULL DEFAULT 'Pending'
    CHECK (delivery_status IN (
      'Pending',
      'Scheduled',
      'Out for Delivery',
      'Delivered',
      'Picked Up',
      'Returned',
      'Cancelled'
    )),
  scheduled_time TIMESTAMPTZ,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0
    CHECK (delivery_fee >= 0),
  CONSTRAINT fk_booking_locations_booking_item_id_booking_items
    FOREIGN KEY (booking_item_id) REFERENCES booking_items (id)
);
UPDATE booking_locations
SET delivery_fee = 0
WHERE delivery_fee IS NULL;

ALTER TABLE booking_locations
  ALTER COLUMN delivery_fee SET DEFAULT 0,
  ALTER COLUMN delivery_fee SET NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'booking_locations_pickup_type_check'
      AND conrelid = 'booking_locations'::regclass
  ) THEN
    ALTER TABLE booking_locations
      ADD CONSTRAINT booking_locations_pickup_type_check
      CHECK (pickup_type IN ('Office', 'Delivery'));
  END IF;
END $$;

COMMIT;