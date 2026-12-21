-- Moves every email and password hash from users into the new user_credentials table.
-- Run once on an existing database (for example Neon). New databases get the new tables from schema.sql.
-- Everything is inside one transaction: if any step fails, nothing changes.

BEGIN;

CREATE TABLE IF NOT EXISTS user_credentials (
  user_id INTEGER PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_user_credentials_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

INSERT INTO user_credentials (user_id, email, password_hash)
SELECT id, LOWER(email), password_hash
FROM users
ON CONFLICT (user_id) DO NOTHING;

ALTER TABLE users DROP COLUMN email;
ALTER TABLE users DROP COLUMN password_hash;

COMMIT;
