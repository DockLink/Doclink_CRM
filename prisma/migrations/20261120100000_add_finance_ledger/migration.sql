-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('income', 'expense', 'transfer');
CREATE TYPE "LedgerCategoryKind" AS ENUM ('income', 'expense');
CREATE TYPE "LedgerPartyKind" AS ENUM ('employee', 'contractor', 'vendor');
CREATE TYPE "LedgerPartySource" AS ENUM ('invoice_client', 'ledger_party');
CREATE TYPE "LedgerReimbursementStatus" AS ENUM ('owed', 'reimbursed');
CREATE TYPE "LedgerHistoryAction" AS ENUM ('create', 'update', 'void', 'bulk_update', 'import', 'import_undo', 'reconcile', 'unreconcile');

-- CreateTable
CREATE TABLE "ledger_accounts" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "opening_balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "opening_date" DATE NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'LKR',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ledger_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "LedgerCategoryKind" NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "system_key" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ledger_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ledger_parties" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "LedgerPartyKind" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ledger_parties_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ledger_import_batches" (
    "id" UUID NOT NULL,
    "filename" TEXT NOT NULL,
    "mapping" JSONB NOT NULL,
    "summary" JSONB,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undone_at" TIMESTAMP(3),

    CONSTRAINT "ledger_import_batches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "account_id" UUID NOT NULL,
    "type" "LedgerEntryType" NOT NULL,
    "category_id" UUID NOT NULL,
    "party_source" "LedgerPartySource" NOT NULL,
    "invoice_client_id" UUID,
    "ledger_party_id" UUID,
    "contact_person" TEXT,
    "description" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'LKR',
    "recurring" BOOLEAN NOT NULL DEFAULT false,
    "invoice_id" UUID,
    "invoice_payment_id" UUID,
    "related_invoice_client_id" UUID,
    "project_label" TEXT,
    "receipt_path" TEXT,
    "paid_personally" BOOLEAN NOT NULL DEFAULT false,
    "reimbursement_status" "LedgerReimbursementStatus",
    "reimbursed_at" DATE,
    "reconciled" BOOLEAN NOT NULL DEFAULT false,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" UUID,
    "transfer_group_id" UUID,
    "transfer_counterpart_id" UUID,
    "refund_of_entry_id" UUID,
    "import_batch_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ledger_entry_history" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" "LedgerHistoryAction" NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entry_history_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ledger_saved_filters" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "filter" JSONB NOT NULL,
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ledger_saved_filters_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ledger_import_mappings" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "mapping" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_import_mappings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ledger_month_locks" (
    "id" UUID NOT NULL,
    "year_month" TEXT NOT NULL,
    "account_id" UUID,
    "locked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_by_id" UUID NOT NULL,
    "unlock_reason" TEXT,
    "unlocked_at" TIMESTAMP(3),
    "unlocked_by_id" UUID,

    CONSTRAINT "ledger_month_locks_pkey" PRIMARY KEY ("id")
);

-- Indexes / uniques
CREATE UNIQUE INDEX "ledger_accounts_code_key" ON "ledger_accounts"("code");
CREATE UNIQUE INDEX "ledger_categories_system_key_key" ON "ledger_categories"("system_key");
CREATE UNIQUE INDEX "ledger_categories_kind_name_key" ON "ledger_categories"("kind", "name");
CREATE INDEX "ledger_parties_name_idx" ON "ledger_parties"("name");
CREATE INDEX "ledger_parties_kind_is_active_idx" ON "ledger_parties"("kind", "is_active");
CREATE UNIQUE INDEX "ledger_entries_invoice_payment_id_key" ON "ledger_entries"("invoice_payment_id");
CREATE UNIQUE INDEX "ledger_entries_transfer_counterpart_id_key" ON "ledger_entries"("transfer_counterpart_id");
CREATE INDEX "ledger_entries_date_idx" ON "ledger_entries"("date");
CREATE INDEX "ledger_entries_account_id_date_idx" ON "ledger_entries"("account_id", "date");
CREATE INDEX "ledger_entries_type_date_idx" ON "ledger_entries"("type", "date");
CREATE INDEX "ledger_entries_import_batch_id_idx" ON "ledger_entries"("import_batch_id");
CREATE INDEX "ledger_entries_voided_date_idx" ON "ledger_entries"("voided", "date");
CREATE INDEX "ledger_entries_reconciled_account_id_idx" ON "ledger_entries"("reconciled", "account_id");
CREATE INDEX "ledger_entries_date_amount_description_idx" ON "ledger_entries"("date", "amount", "description");
CREATE INDEX "ledger_entries_recurring_voided_idx" ON "ledger_entries"("recurring", "voided");
CREATE INDEX "ledger_entries_paid_personally_reimbursement_status_idx" ON "ledger_entries"("paid_personally", "reimbursement_status");
CREATE INDEX "ledger_entry_history_entry_id_changed_at_idx" ON "ledger_entry_history"("entry_id", "changed_at");
CREATE INDEX "ledger_saved_filters_owner_id_idx" ON "ledger_saved_filters"("owner_id");
CREATE INDEX "ledger_import_batches_created_at_idx" ON "ledger_import_batches"("created_at");
CREATE UNIQUE INDEX "ledger_import_mappings_owner_id_key" ON "ledger_import_mappings"("owner_id");
CREATE INDEX "ledger_month_locks_year_month_idx" ON "ledger_month_locks"("year_month");
CREATE UNIQUE INDEX "ledger_month_locks_year_month_account_id_key" ON "ledger_month_locks"("year_month", "account_id");

-- ForeignKeys
ALTER TABLE "ledger_parties" ADD CONSTRAINT "ledger_parties_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_import_batches" ADD CONSTRAINT "ledger_import_batches_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "ledger_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_invoice_client_id_fkey" FOREIGN KEY ("invoice_client_id") REFERENCES "invoice_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_ledger_party_id_fkey" FOREIGN KEY ("ledger_party_id") REFERENCES "ledger_parties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_related_invoice_client_id_fkey" FOREIGN KEY ("related_invoice_client_id") REFERENCES "invoice_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_invoice_payment_id_fkey" FOREIGN KEY ("invoice_payment_id") REFERENCES "invoice_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "ledger_import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transfer_counterpart_id_fkey" FOREIGN KEY ("transfer_counterpart_id") REFERENCES "ledger_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_refund_of_entry_id_fkey" FOREIGN KEY ("refund_of_entry_id") REFERENCES "ledger_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_entry_history" ADD CONSTRAINT "ledger_entry_history_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "ledger_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ledger_entry_history" ADD CONSTRAINT "ledger_entry_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_saved_filters" ADD CONSTRAINT "ledger_saved_filters_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ledger_import_mappings" ADD CONSTRAINT "ledger_import_mappings_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ledger_month_locks" ADD CONSTRAINT "ledger_month_locks_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ledger_month_locks" ADD CONSTRAINT "ledger_month_locks_locked_by_id_fkey" FOREIGN KEY ("locked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_month_locks" ADD CONSTRAINT "ledger_month_locks_unlocked_by_id_fkey" FOREIGN KEY ("unlocked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
