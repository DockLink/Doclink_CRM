-- Allow more than one non-void invoice for the same client in the same billing month.
DROP INDEX IF EXISTS "invoices_client_billing_month_nonvoid_key";
