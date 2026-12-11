-- CreateEnum
CREATE TYPE "FollowUpKind" AS ENUM ('general', 'proposal');

-- CreateTable
CREATE TABLE "lead_stage_history" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "from_stage_id" UUID,
    "to_stage_id" UUID NOT NULL,
    "changed_by" UUID NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_stage_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_followups" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "scheduled_for" TIMESTAMP(3) NOT NULL,
    "kind" "FollowUpKind" NOT NULL DEFAULT 'general',
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "lead_followups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lead_stage_history_changed_at_idx" ON "lead_stage_history"("changed_at");

-- CreateIndex
CREATE INDEX "lead_stage_history_to_stage_id_changed_at_idx" ON "lead_stage_history"("to_stage_id", "changed_at");

-- CreateIndex
CREATE INDEX "lead_stage_history_lead_id_changed_at_idx" ON "lead_stage_history"("lead_id", "changed_at");

-- CreateIndex
CREATE INDEX "lead_followups_scheduled_for_idx" ON "lead_followups"("scheduled_for");

-- CreateIndex
CREATE INDEX "lead_followups_lead_id_scheduled_for_idx" ON "lead_followups"("lead_id", "scheduled_for");

-- CreateIndex
CREATE INDEX "leads_niche_idx" ON "leads"("niche");

-- CreateIndex
CREATE INDEX "leads_priority_idx" ON "leads"("priority");

-- CreateIndex
CREATE INDEX "leads_proposal_sent_date_idx" ON "leads"("proposal_sent_date");

-- CreateIndex
CREATE INDEX "activities_outcome_created_at_idx" ON "activities"("outcome", "created_at");

-- AddForeignKey
ALTER TABLE "lead_stage_history" ADD CONSTRAINT "lead_stage_history_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_stage_history" ADD CONSTRAINT "lead_stage_history_from_stage_id_fkey" FOREIGN KEY ("from_stage_id") REFERENCES "pipeline_stages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_stage_history" ADD CONSTRAINT "lead_stage_history_to_stage_id_fkey" FOREIGN KEY ("to_stage_id") REFERENCES "pipeline_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_stage_history" ADD CONSTRAINT "lead_stage_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_followups" ADD CONSTRAINT "lead_followups_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_followups" ADD CONSTRAINT "lead_followups_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
