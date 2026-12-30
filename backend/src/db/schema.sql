Begin;
-- pg_trgm: lets PostgreSQL search for text anywhere inside a value quickly (used by the car search)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30),
  role VARCHAR(20) NOT NULL CHECK (role IN ('Admin', 'Customer')),
  account_status VARCHAR(20) NOT NULL CHECK (account_status IN ('Pending', 'Active', 'Suspended', 'Deactivated')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  profile_image_url TEXT
);

-- Login details (email and password) live in their own table, used only to log in and reset a password.
CREATE TABLE IF NOT EXISTS user_credentials (
  user_id INTEGER PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_user_credentials_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_avatars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL UNIQUE,
  image BYTEA NOT NULL,
  mime_type VARCHAR(20) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  CONSTRAINT fk_user_avatars_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS customer_profiles (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE,
  customer_type VARCHAR(20) NOT NULL CHECK (customer_type IN ('Individual', 'Company')),
  CONSTRAINT fk_customer_profiles_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  customer_profile_id INTEGER NOT NULL UNIQUE,
  company_name VARCHAR(200) NOT NULL,
  registration_number VARCHAR(100) UNIQUE,
  address TEXT,
  contact_email VARCHAR(255),
  contact_phone VARCHAR(30),
  CONSTRAINT fk_companies_customer_profile_id_customer_profiles FOREIGN KEY (customer_profile_id) REFERENCES customer_profiles (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS company_members (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  membership_status VARCHAR(20) NOT NULL CHECK (membership_status IN ('Pending', 'Active', 'Rejected', 'Removed')),
  CONSTRAINT company_members_unique_0 UNIQUE (company_id, user_id),
  CONSTRAINT fk_company_members_company_id_companies FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
  CONSTRAINT fk_company_members_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE IF NOT EXISTS cars (
  id SERIAL PRIMARY KEY,
  category_id INTEGER,
  brand VARCHAR(100) NOT NULL,
  model VARCHAR(100) NOT NULL,
  year INTEGER NOT NULL,
  license_plate VARCHAR(30) NOT NULL UNIQUE,
  color VARCHAR(50),
  description TEXT NOT NULL,
  daily_price DECIMAL(10,2) NOT NULL,
  weekly_price DECIMAL(10,2),
  monthly_price DECIMAL(10,2),
  transmission VARCHAR(30) NOT NULL,
  fuel_type VARCHAR(30) NOT NULL,
  engine_capacity VARCHAR(50),
  horsepower INTEGER,
  fuel_consumption DECIMAL(6,2),
  seats INTEGER NOT NULL,
  doors INTEGER NOT NULL,
  mileage_policy TEXT,
  car_status VARCHAR(30) NOT NULL DEFAULT 'Active' CHECK (car_status IN ('Active', 'Inactive', 'Under Maintenance', 'Retired')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT fk_cars_category_id_categories FOREIGN KEY (category_id) REFERENCES categories (id)
);

CREATE TABLE IF NOT EXISTS car_images (
  id SERIAL PRIMARY KEY,
  car_id INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  image_type VARCHAR(30),
  is_primary BOOLEAN DEFAULT false,
  CONSTRAINT fk_car_images_car_id_cars FOREIGN KEY (car_id) REFERENCES cars (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS uploaded_car_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image BYTEA NOT NULL,
  mime_type VARCHAR(20) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS features (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE IF NOT EXISTS car_features (
  id SERIAL PRIMARY KEY,
  car_id INTEGER NOT NULL,
  feature_id INTEGER NOT NULL,
  CONSTRAINT car_features_unique_0 UNIQUE (car_id, feature_id),
  CONSTRAINT fk_car_features_car_id_cars FOREIGN KEY (car_id) REFERENCES cars (id) ON DELETE CASCADE,
  CONSTRAINT fk_car_features_feature_id_features FOREIGN KEY (feature_id) REFERENCES features (id)
);

CREATE TABLE IF NOT EXISTS user_documents (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  document_type VARCHAR(50) NOT NULL,
  document_side VARCHAR(20) CHECK (document_side IN ('Front', 'Back')),
  file_url TEXT,
  file_data BYTEA,
  mime_type VARCHAR(30) CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  verification_status VARCHAR(30) NOT NULL DEFAULT 'Pending' CHECK (verification_status IN ('Pending', 'Approved', 'Rejected', 'Resubmission Required')),
  expiry_date DATE,
  uploaded_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT fk_user_documents_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS company_documents (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL,
  document_type VARCHAR(100) NOT NULL,
  file_url TEXT,
  file_data BYTEA,
  mime_type VARCHAR(30) CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  verification_status VARCHAR(30) NOT NULL DEFAULT 'Pending' CHECK (verification_status IN ('Pending', 'Approved', 'Rejected', 'Resubmission Required')),
  uploaded_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT fk_company_documents_company_id_companies FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  company_id INTEGER,
  booking_status VARCHAR(30) NOT NULL DEFAULT 'Pending' CHECK (booking_status IN ('Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Completed')),
  total_amount DECIMAL(10,2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  hold_expires_at TIMESTAMPTZ,
  reviewed_by INTEGER,
  reviewed_at TIMESTAMPTZ,
  admin_notes TEXT,
  CONSTRAINT fk_bookings_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_bookings_company_id_companies FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
  CONSTRAINT fk_bookings_reviewed_by_users FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS booking_status_history (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL,
  previous_status VARCHAR(30) CHECK (previous_status IN ('Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Completed')),
  new_status VARCHAR(30) NOT NULL CHECK (new_status IN ('Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Completed')),
  changed_by INTEGER,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_booking_status_history_booking_id_bookings
    FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_status_history_changed_by_users
    FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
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

CREATE TABLE IF NOT EXISTS booking_items (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL,
  car_id INTEGER NOT NULL,
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  daily_price_snapshot DECIMAL(10,2) NOT NULL,
  item_status VARCHAR(30) NOT NULL DEFAULT 'Pending' CHECK (item_status IN ('Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Active', 'Completed')),
  item_total DECIMAL(10,2) CHECK (item_total >= 0),
  CONSTRAINT fk_booking_items_booking_id_bookings FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_items_car_id_cars FOREIGN KEY (car_id) REFERENCES cars (id)
);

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

CREATE TABLE IF NOT EXISTS booking_drivers (
  id SERIAL PRIMARY KEY,
  booking_item_id INTEGER NOT NULL,
  driver_user_id INTEGER NOT NULL,
  CONSTRAINT booking_drivers_unique_0 UNIQUE (booking_item_id, driver_user_id),
  CONSTRAINT fk_booking_drivers_booking_item_id_booking_items FOREIGN KEY (booking_item_id) REFERENCES booking_items (id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_drivers_driver_user_id_users FOREIGN KEY (driver_user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS maintenance (
  id SERIAL PRIMARY KEY,
  car_id INTEGER NOT NULL,
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  description TEXT,
  maintenance_status VARCHAR(30) NOT NULL CHECK (maintenance_status IN ('Scheduled', 'In Progress', 'Completed', 'Cancelled')),
  CONSTRAINT fk_maintenance_car_id_cars FOREIGN KEY (car_id) REFERENCES cars (id)
);

CREATE OR REPLACE FUNCTION block_booking_during_maintenance()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.item_status IN ('Pending', 'Approved', 'Active') AND EXISTS (
    SELECT 1
    FROM maintenance
    WHERE maintenance.car_id = NEW.car_id
      AND maintenance.maintenance_status IN ('Scheduled', 'In Progress')
      AND maintenance.start_date < NEW.end_date
      AND maintenance.end_date > NEW.start_date
  ) THEN
    RAISE EXCEPTION 'This car is in maintenance during these dates.'
      USING ERRCODE = 'exclusion_violation', CONSTRAINT = 'booking_items_not_during_maintenance';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER booking_items_not_during_maintenance
BEFORE INSERT OR UPDATE OF car_id, start_date, end_date, item_status ON booking_items
FOR EACH ROW EXECUTE FUNCTION block_booking_during_maintenance();

CREATE TABLE IF NOT EXISTS booking_locations (
  id SERIAL PRIMARY KEY,
  booking_item_id INTEGER NOT NULL UNIQUE,
  pickup_type VARCHAR(30) NOT NULL CHECK (pickup_type IN ('Office', 'Delivery')),
  pickup_address TEXT,
  delivery_address TEXT,
  delivery_status VARCHAR(30) NOT NULL DEFAULT 'Pending' CHECK
  (delivery_status IN ('Pending', 'Scheduled', 'Out for Delivery', 'Delivered', 'Picked Up', 'Returned', 'Cancelled')),
  scheduled_time TIMESTAMPTZ,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  CONSTRAINT
  fk_booking_locations_booking_item_id_booking_items
  FOREIGN KEY (booking_item_id) REFERENCES booking_items (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(50),
  payment_status VARCHAR(30) NOT NULL CHECK (payment_status IN ('Pending', 'Paid', 'Failed', 'Refunded')),
  transaction_reference VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT fk_payments_booking_id_bookings FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL,
  invoice_number VARCHAR(100) NOT NULL UNIQUE,
  total_amount DECIMAL(10,2) NOT NULL,
  issue_date TIMESTAMPTZ DEFAULT NOW(),
  invoice_status VARCHAR(30) NOT NULL CHECK (invoice_status IN ('Unpaid', 'Paid', 'Cancelled')),
  CONSTRAINT fk_invoices_booking_id_bookings FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_notifications_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS verification_reviews (
  id SERIAL PRIMARY KEY,
  document_id INTEGER,
  company_document_id INTEGER,
  admin_id INTEGER NOT NULL,
  decision VARCHAR(30) NOT NULL CHECK (decision IN ('Approved', 'Rejected', 'Resubmission Required')),
  notes TEXT,
  reviewed_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT verification_reviews_company_document_id_check CHECK ((document_id IS NULL) <> (company_document_id IS NULL)),
  CONSTRAINT fk_verification_reviews_document_id_user_documents FOREIGN KEY (document_id) REFERENCES user_documents (id) ON DELETE CASCADE,
  CONSTRAINT fk_verification_reviews_company_document_id_company_documents FOREIGN KEY (company_document_id) REFERENCES company_documents (id) ON DELETE CASCADE,
  CONSTRAINT fk_verification_reviews_admin_id_users FOREIGN KEY (admin_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER,
  action VARCHAR(100) NOT NULL,
  entity VARCHAR(50),
  entity_id INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT fk_activity_logs_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- Password reset links (SCRUM-45). Only a SHA-256 hash of each token is stored.
-- A token works once (used_at) and only until expires_at.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT fk_password_reset_tokens_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens (user_id);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL,
  car_id INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pk_favorites PRIMARY KEY (user_id, car_id),
  CONSTRAINT fk_favorites_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_favorites_car_id_cars FOREIGN KEY (car_id) REFERENCES cars (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_favorites_car_id ON favorites (car_id);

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

-- Indexes on foreign-key columns (PostgreSQL does not create these automatically)
CREATE INDEX IF NOT EXISTS idx_company_members_user_id ON company_members (user_id);
CREATE INDEX IF NOT EXISTS idx_cars_category_id ON cars (category_id);
CREATE INDEX IF NOT EXISTS idx_car_images_car_id ON car_images (car_id);
CREATE INDEX IF NOT EXISTS idx_car_features_feature_id ON car_features (feature_id);
CREATE INDEX IF NOT EXISTS idx_user_documents_user_id ON user_documents (user_id);
CREATE INDEX IF NOT EXISTS idx_company_documents_company_id ON company_documents (company_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_company_id ON bookings (company_id);
CREATE INDEX IF NOT EXISTS idx_bookings_reviewed_by ON bookings (reviewed_by);
CREATE INDEX IF NOT EXISTS idx_booking_items_booking_id ON booking_items (booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_items_car_id ON booking_items (car_id);
CREATE INDEX IF NOT EXISTS idx_booking_drivers_driver_user_id ON booking_drivers (driver_user_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_car_id ON maintenance (car_id);
CREATE INDEX IF NOT EXISTS idx_payments_booking_id ON payments (booking_id);
CREATE INDEX IF NOT EXISTS idx_invoices_booking_id ON invoices (booking_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id_is_read
  ON notifications (user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_verification_reviews_document_id ON verification_reviews (document_id);
CREATE INDEX IF NOT EXISTS idx_verification_reviews_company_document_id ON verification_reviews (company_document_id);
CREATE INDEX IF NOT EXISTS idx_verification_reviews_admin_id ON verification_reviews (admin_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON activity_logs (user_id);

-- Indexes for searching, filtering and sorting cars (SCRUM-53)
CREATE INDEX IF NOT EXISTS idx_cars_car_status ON cars (car_status);
CREATE INDEX IF NOT EXISTS idx_cars_daily_price ON cars (daily_price);
CREATE INDEX IF NOT EXISTS idx_cars_transmission ON cars (transmission);
CREATE INDEX IF NOT EXISTS idx_cars_fuel_type ON cars (fuel_type);
CREATE INDEX IF NOT EXISTS idx_cars_seats ON cars (seats);
CREATE INDEX IF NOT EXISTS idx_cars_brand_model ON cars (brand, model);
-- Search by name anywhere in "brand model" (e.g. 'm4' or 'bmw m4'). To use it, queries must
-- search exactly (brand || ' ' || model), for example: (brand || ' ' || model) ILIKE '%m4%'
CREATE INDEX IF NOT EXISTS idx_cars_name_trgm ON cars USING gin ((brand || ' ' || model) gin_trgm_ops);

Commit;
