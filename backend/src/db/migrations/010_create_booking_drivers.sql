BEGIN;

CREATE TABLE IF NOT EXISTS booking_drivers (
  id SERIAL PRIMARY KEY,
  booking_item_id INTEGER NOT NULL,
  driver_user_id INTEGER NOT NULL,
  CONSTRAINT booking_drivers_unique_0 UNIQUE (booking_item_id, driver_user_id),
  CONSTRAINT fk_booking_drivers_booking_item_id_booking_items
    FOREIGN KEY (booking_item_id) REFERENCES booking_items (id),
  CONSTRAINT fk_booking_drivers_driver_user_id_users
    FOREIGN KEY (driver_user_id) REFERENCES users (id)
);

CREATE INDEX IF NOT EXISTS idx_booking_drivers_driver_user_id
  ON booking_drivers (driver_user_id);

COMMIT;
