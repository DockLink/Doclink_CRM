-- AlterTable
ALTER TABLE "invoice_line_items" ADD COLUMN "is_late_fee" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "invoice_payments" ADD COLUMN "late_fee_amount" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ledger_entries" ADD COLUMN "late_fee_amount" DECIMAL(14,2) NOT NULL DEFAULT 0;
