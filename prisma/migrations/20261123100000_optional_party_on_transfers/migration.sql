-- Allow ledger entries (e.g. account transfers) without a party.
ALTER TABLE "ledger_entries" ALTER COLUMN "party_source" DROP NOT NULL;
