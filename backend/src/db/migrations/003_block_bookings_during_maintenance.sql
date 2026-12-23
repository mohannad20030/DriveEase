BEGIN;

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

COMMIT;
