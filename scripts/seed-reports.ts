import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { CALL_OUTCOMES } from "../lib/reports/constants";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
config({ path: path.resolve(__dirname, "..", ".env") });

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DIRECT_URL or DATABASE_URL is required to seed report demo data.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString,
    ssl: { rejectUnauthorized: false },
  }),
});

const DEMO_LEAD_ID_PREFIX = "d0c11e00-0000-4000-8000-";
const DEMO_ACTIVITY_ID_PREFIX = "d0c11e01-0000-4000-8000-";

function demoId(prefix: string, value: number) {
  return `${prefix}${value.toString(16).padStart(12, "0")}`;
}

function colomboYmd(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function shiftYmd(ymd: string, days: number) {
  const [year, month, day] = ymd.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

function colomboTimeAsUtc(ymd: string, hour: number, minute = 0) {
  const [year, month, day] = ymd.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - 5, minute - 30));
}

const DEMO_LEADS = [
  { niche: "Hotel", priority: "hot" },
  { niche: "hotel ", priority: "warm" },
  { niche: "F&B", priority: "cold" },
  { niche: "Construction", priority: "hot" },
  { niche: "Tourism", priority: "warm" },
  { niche: "Healthcare", priority: "cold" },
  { niche: "Hotel", priority: "cold" },
  { niche: "F&B", priority: "hot" },
  { niche: "Construction", priority: "warm" },
  { niche: "Tourism", priority: "cold" },
  { niche: "Healthcare", priority: "hot" },
  { niche: "hotel ", priority: "cold" },
] as const;

async function main() {
  const [assignee, stage] = await Promise.all([
    prisma.user.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }),
    prisma.pipelineStage.findFirst({
      where: { isActive: true },
      orderBy: { position: "asc" },
      select: { id: true },
    }),
  ]);
  if (!assignee || !stage) {
    throw new Error("Create an active CRM user and pipeline stage before seeding report data.");
  }

  const today = colomboYmd(new Date());
  let activityNumber = 1;
  for (let index = 0; index < DEMO_LEADS.length; index += 1) {
    const scenario = DEMO_LEADS[index];
    const leadId = demoId(DEMO_LEAD_ID_PREFIX, index + 1);
    const proposalSentDate =
      index % 3 === 0
        ? colomboTimeAsUtc(shiftYmd(today, -(index % 5)), 12)
        : null;
    const leadData = {
      company: `Reports Demo ${String(index + 1).padStart(2, "0")}`,
      niche: scenario.niche,
      priority: scenario.priority,
      stageId: stage.id,
      assigneeId: assignee.id,
      createdAt: colomboTimeAsUtc(shiftYmd(today, 15 + (index % 10)), 10),
      proposalSent: proposalSentDate !== null,
      proposalSentDate,
    };

    await prisma.lead.upsert({
      where: { id: leadId },
      create: { id: leadId, ...leadData },
      update: leadData,
    });

    for (let callIndex = 0; callIndex < 3; callIndex += 1) {
      const daysAgo =
        callIndex === 0
          ? 0
          : 1 + ((index * 3 + callIndex * 5) % 14);
      const outcome = CALL_OUTCOMES[(index + callIndex * 2) % CALL_OUTCOMES.length];
      const createdAt = colomboTimeAsUtc(
        shiftYmd(today, -daysAgo),
        9 + ((index * 2 + callIndex) % 8),
        (index * 11 + callIndex * 13) % 60,
      );
      const id = demoId(DEMO_ACTIVITY_ID_PREFIX, activityNumber);
      activityNumber += 1;
      const activityData = {
        leadId,
        outcome,
        notes: "Seeded demo call for Reports charts",
        loggedBy: assignee.id,
        createdAt,
      };

      await prisma.activity.upsert({
        where: { id },
        create: { id, ...activityData },
        update: activityData,
      });
    }
  }

  console.log(
    `Seeded ${DEMO_LEADS.length} report demo leads and ${DEMO_LEADS.length * 3} call logs across recent Sri Lanka dates.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Reports demo seed failed", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
