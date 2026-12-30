-- When a user is deleted, all their rows in the other tables are deleted too.
ALTER TABLE customer_profiles
  DROP CONSTRAINT IF EXISTS fk_customer_profiles_user_id_users,
  ADD CONSTRAINT fk_customer_profiles_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE companies
  DROP CONSTRAINT IF EXISTS fk_companies_customer_profile_id_customer_profiles,
  ADD CONSTRAINT fk_companies_customer_profile_id_customer_profiles FOREIGN KEY (customer_profile_id) REFERENCES customer_profiles (id) ON DELETE CASCADE;
ALTER TABLE company_members
  DROP CONSTRAINT IF EXISTS fk_company_members_company_id_companies,
  ADD CONSTRAINT fk_company_members_company_id_companies FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE;
ALTER TABLE company_members
  DROP CONSTRAINT IF EXISTS fk_company_members_user_id_users,
  ADD CONSTRAINT fk_company_members_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE company_documents
  DROP CONSTRAINT IF EXISTS fk_company_documents_company_id_companies,
  ADD CONSTRAINT fk_company_documents_company_id_companies FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE;
ALTER TABLE user_documents
  DROP CONSTRAINT IF EXISTS fk_user_documents_user_id_users,
  ADD CONSTRAINT fk_user_documents_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE verification_reviews
  DROP CONSTRAINT IF EXISTS fk_verification_reviews_document_id_user_documents,
  ADD CONSTRAINT fk_verification_reviews_document_id_user_documents FOREIGN KEY (document_id) REFERENCES user_documents (id) ON DELETE CASCADE;
ALTER TABLE verification_reviews
  DROP CONSTRAINT IF EXISTS fk_verification_reviews_company_document_id_company_documents,
  ADD CONSTRAINT fk_verification_reviews_company_document_id_company_documents FOREIGN KEY (company_document_id) REFERENCES company_documents (id) ON DELETE CASCADE;
ALTER TABLE notifications
  DROP CONSTRAINT IF EXISTS fk_notifications_user_id_users,
  ADD CONSTRAINT fk_notifications_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE activity_logs
  DROP CONSTRAINT IF EXISTS fk_activity_logs_user_id_users,
  ADD CONSTRAINT fk_activity_logs_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE bookings
  DROP CONSTRAINT IF EXISTS fk_bookings_user_id_users,
  ADD CONSTRAINT fk_bookings_user_id_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE bookings
  DROP CONSTRAINT IF EXISTS fk_bookings_company_id_companies,
  ADD CONSTRAINT fk_bookings_company_id_companies FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE;
ALTER TABLE booking_status_history
  DROP CONSTRAINT IF EXISTS fk_booking_status_history_booking_id_bookings,
  ADD CONSTRAINT fk_booking_status_history_booking_id_bookings FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE;
ALTER TABLE booking_items
  DROP CONSTRAINT IF EXISTS fk_booking_items_booking_id_bookings,
  ADD CONSTRAINT fk_booking_items_booking_id_bookings FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE;
ALTER TABLE booking_drivers
  DROP CONSTRAINT IF EXISTS fk_booking_drivers_booking_item_id_booking_items,
  ADD CONSTRAINT fk_booking_drivers_booking_item_id_booking_items FOREIGN KEY (booking_item_id) REFERENCES booking_items (id) ON DELETE CASCADE;
ALTER TABLE booking_drivers
  DROP CONSTRAINT IF EXISTS fk_booking_drivers_driver_user_id_users,
  ADD CONSTRAINT fk_booking_drivers_driver_user_id_users FOREIGN KEY (driver_user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE booking_locations
  DROP CONSTRAINT IF EXISTS fk_booking_locations_booking_item_id_booking_items,
  ADD CONSTRAINT fk_booking_locations_booking_item_id_booking_items FOREIGN KEY (booking_item_id) REFERENCES booking_items (id) ON DELETE CASCADE;
ALTER TABLE payments
  DROP CONSTRAINT IF EXISTS fk_payments_booking_id_bookings,
  ADD CONSTRAINT fk_payments_booking_id_bookings FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE;
ALTER TABLE invoices
  DROP CONSTRAINT IF EXISTS fk_invoices_booking_id_bookings,
  ADD CONSTRAINT fk_invoices_booking_id_bookings FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE;

-- Bookings of other customers stay, and only forget who changed them.
ALTER TABLE bookings
  DROP CONSTRAINT IF EXISTS fk_bookings_reviewed_by_users,
  ADD CONSTRAINT fk_bookings_reviewed_by_users FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE booking_status_history
  DROP CONSTRAINT IF EXISTS fk_booking_status_history_changed_by_users,
  ADD CONSTRAINT fk_booking_status_history_changed_by_users FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL;
