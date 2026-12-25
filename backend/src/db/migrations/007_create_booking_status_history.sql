BEGIN;

CREATE TABLE IF NOT EXISTS booking_status_history (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL,
  previous_status VARCHAR(30) CHECK (previous_status IN ('Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Completed')),
  new_status VARCHAR(30) NOT NULL CHECK (new_status IN ('Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Completed')),
  changed_by INTEGER,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_booking_status_history_booking_id_bookings
    FOREIGN KEY (booking_id) REFERENCES bookings (id),
  CONSTRAINT fk_booking_status_history_changed_by_users
    FOREIGN KEY (changed_by) REFERENCES users (id)
);

CREATE INDEX IF NOT EXISTS idx_booking_status_history_booking_id_changed_at
  ON booking_status_history (booking_id, changed_at);

CREATE OR REPLACE FUNCTION record_booking_status_history()
RETURNS TRIGGER AS $$
DECLARE
  actor_id INTEGER;
  actor_setting TEXT;
BEGIN
  -- This setting is not authentication; only trusted backend code may set it.
  actor_setting := NULLIF(current_setting('app.booking_status_changed_by', true), '');
  IF actor_setting ~ '^[0-9]+$' THEN
    BEGIN
      actor_id := actor_setting::INTEGER;
    EXCEPTION WHEN numeric_value_out_of_range THEN
      actor_id := NULL;
    END;
  END IF;

  IF actor_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM users WHERE id = actor_id
  ) THEN
    actor_id := NULL;
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO booking_status_history (booking_id, previous_status, new_status, changed_by)
    VALUES (NEW.id, NULL, NEW.booking_status, actor_id);
  ELSIF OLD.booking_status IS DISTINCT FROM NEW.booking_status THEN
    INSERT INTO booking_status_history (booking_id, previous_status, new_status, changed_by)
    VALUES (NEW.id, OLD.booking_status, NEW.booking_status, actor_id);
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER booking_status_history_on_change
AFTER INSERT OR UPDATE OF booking_status ON bookings
FOR EACH ROW EXECUTE FUNCTION record_booking_status_history();

COMMIT;
