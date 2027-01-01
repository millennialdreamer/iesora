BEGIN;
-- Keep the v1 constraint until the two stronger, scoped constraints are in place.
CREATE UNIQUE INDEX one_open_application_per_student
 ON contract_applications(student_id,property_id)
 WHERE status IN ('pending','reviewing','needs_info','approved');
CREATE UNIQUE INDEX one_contract_candidate_per_property
 ON contract_applications(property_id) WHERE status='approved';
CREATE INDEX applications_by_listing ON contract_applications(property_id,status);
DROP INDEX one_active_application_per_property;
COMMIT;
