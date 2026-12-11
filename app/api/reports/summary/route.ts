import { NextResponse } from "next/server";
import { checkRateLimit, requireProfile, requireReportsAccess } from "@/lib/api-auth";
import { parseReportPeriod } from "@/lib/report-period";
import { parseReportFilters } from "@/lib/reports/filters";
import { computeReportSummary } from "@/lib/reports/compute";

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "reports-summary");
  if (limited) return limited;

  const { profile, response } = await requireProfile(request);
  if (response || !profile) return response ?? NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const forbidden = requireReportsAccess(profile);
  if (forbidden) return forbidden;

  try {
    const { searchParams } = new URL(request.url);
    const periodResult = parseReportPeriod({
      period: searchParams.get("period"),
      date: searchParams.get("date"),
      start: searchParams.get("start"),
      end: searchParams.get("end"),
    });
    if (!periodResult.ok) {
      return NextResponse.json({ error: periodResult.error }, { status: 400 });
    }

    const filters = parseReportFilters(searchParams);
    const summary = await computeReportSummary(filters, periodResult.period);
    return NextResponse.json(summary);
  } catch (error) {
    console.error("Reports summary failed", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Unable to load the report. Please try again." },
      { status: 500 },
    );
  }
}
