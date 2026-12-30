CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY,
  booking_item_id INTEGER NOT NULL,
  rating SMALLINT NOT NULL,
  comment VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_reviews_booking_item_id UNIQUE (booking_item_id),
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_reviews_booking_item_id_booking_items
    FOREIGN KEY (booking_item_id) REFERENCES booking_items (id) ON DELETE CASCADE
);
