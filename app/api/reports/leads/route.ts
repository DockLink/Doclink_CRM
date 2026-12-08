import { NextResponse } from "next/server";
import { checkRateLimit, requireProfile, requireReportsAccess } from "@/lib/api-auth";
import { parseReportPeriod } from "@/lib/report-period";
import { parseReportFilters } from "@/lib/reports/filters";
import {
  fetchDrillLeads,
  reportTrendBucketWindow,
  resolveDrillLeadIds,
} from "@/lib/reports/compute";
import type { ReportGroupBy, ReportMetricKey } from "@/lib/reports/constants";

const METRICS = new Set<ReportMetricKey>([
  "total_calls",
  "answered",
  "unanswered",
  "meetings_booked",
  "proposals_sent",
  "portfolios_sent",
  "closed_won",
  "closed_lost",
  "dead",
  "new_leads",
  "never_called",
  "leads_contacted",
  "followups_due",
  "followups_completed",
  "followups_missed",
  "reengaged",
  "outcome",
]);

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "reports-leads");
  if (limited) return limited;

  const { profile, response } = await requireProfile(request);
  if (response || !profile) return response ?? NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const forbidden = requireReportsAccess(profile);
  if (forbidden) return forbidden;

  try {
    const { searchParams } = new URL(request.url);
    const metric = (searchParams.get("metric") || "") as ReportMetricKey;
    if (!METRICS.has(metric)) {
      return NextResponse.json({ error: "Unknown report metric" }, { status: 400 });
    }

    const periodResult = parseReportPeriod({
      period: searchParams.get("period"),
      date: searchParams.get("date"),
      start: searchParams.get("start"),
      end: searchParams.get("end"),
    });
    if (!periodResult.ok) {
      return NextResponse.json({ error: periodResult.error }, { status: 400 });
    }

    const bucketType = searchParams.get("bucketType");
    const bucketKey = searchParams.get("bucketKey");
    if ((bucketType && !bucketKey) || (!bucketType && bucketKey)) {
      return NextResponse.json({ error: "Both trend bucket fields are required" }, { status: 400 });
    }
    if (
      bucketType &&
      (!["hour", "day", "week"].includes(bucketType) ||
        !["total_calls", "answered", "unanswered", "leads_contacted"].includes(metric) ||
        !reportTrendBucketWindow(periodResult.period, bucketType, bucketKey!))
    ) {
      return NextResponse.json({ error: "Invalid trend bucket" }, { status: 400 });
    }

    const groupByRaw = searchParams.get("groupBy");
    const validGroupBys = new Set<ReportGroupBy>(["niche", "temperature", "stage"]);
    if (groupByRaw && !validGroupBys.has(groupByRaw as ReportGroupBy)) {
      return NextResponse.json({ error: "Invalid report group" }, { status: 400 });
    }

    const filters = parseReportFilters(searchParams);
    const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get("pageSize") || "25") || 25));
    const q = searchParams.get("q") || undefined;

    const leadIds = await resolveDrillLeadIds(filters, periodResult.period, metric, {
      groupBy: groupByRaw as ReportGroupBy | undefined,
      groupKey: searchParams.get("groupKey"),
      groupKey2: searchParams.get("groupKey2"),
      outcome: searchParams.get("outcome"),
      bucketType,
      bucketKey,
    });

    const result = await fetchDrillLeads(leadIds, page, pageSize, q);
    return NextResponse.json({
      metric,
      period: {
        label: periodResult.period.label,
        startDate: periodResult.period.startDate,
        endDate: periodResult.period.endDate,
      },
      ...result,
    });
  } catch (error) {
    console.error("Reports leads failed", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Unable to load the lead list. Please try again." },
      { status: 500 },
    );
  }
}
