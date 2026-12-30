CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL,
  car_id INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pk_favorites PRIMARY KEY (user_id, car_id),
  CONSTRAINT fk_favorites_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_favorites_car_id_cars FOREIGN KEY (car_id) REFERENCES cars (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_favorites_car_id ON favorites (car_id);
