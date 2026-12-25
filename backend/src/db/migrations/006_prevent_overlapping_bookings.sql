BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_items_valid_date_range'
      AND conrelid = 'booking_items'::regclass
  ) THEN
    ALTER TABLE booking_items
      ADD CONSTRAINT booking_items_valid_date_range
      CHECK (end_date > start_date);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_items_no_overlapping_active_bookings'
      AND conrelid = 'booking_items'::regclass
  ) THEN
    ALTER TABLE booking_items
      ADD CONSTRAINT booking_items_no_overlapping_active_bookings
      EXCLUDE USING gist (
        car_id WITH =,
        tstzrange(start_date, end_date, '[)') WITH &&
      ) WHERE (item_status IN ('Pending', 'Approved', 'Active'));
  END IF;
END;
$$;

COMMIT;
