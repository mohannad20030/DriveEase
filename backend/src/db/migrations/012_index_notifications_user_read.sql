BEGIN;

DROP INDEX IF EXISTS idx_notifications_user_id;

CREATE INDEX IF NOT EXISTS idx_notifications_user_id_is_read
  ON notifications (user_id, is_read);

COMMIT;
