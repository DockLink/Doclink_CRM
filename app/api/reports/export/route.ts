import { NextResponse } from "next/server";
import React from "react";
import * as XLSX from "xlsx";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { checkRateLimit, requireProfile, requireReportsAccess } from "@/lib/api-auth";
import { parseReportPeriod } from "@/lib/report-period";
import { parseReportFilters } from "@/lib/reports/filters";
import { computeReportSummary, fetchDrillLeads, resolveDrillLeadIds } from "@/lib/reports/compute";
import { ReportPdfDocument, type ReportPdfData } from "@/lib/reports/report-pdf";
import { PRIORITY_LABELS } from "@/lib/reports/constants";

function formatGeneratedAtColombo(d = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

function buildFilterSummary(
  filters: ReturnType<typeof parseReportFilters>,
  meta: Awaited<ReturnType<typeof computeReportSummary>>["meta"],
) {
  const parts: string[] = [];
  if (filters.niches.length) {
    parts.push(
      `Niche=${filters.niches.map((n) => (n === "__none__" ? "No niche" : n)).join("|")}`,
    );
  }
  if (filters.priorities.length) {
    parts.push(
      `Temp=${filters.priorities.map((p) => PRIORITY_LABELS[p] ?? p).join("|")}`,
    );
  }
  if (filters.stageIds.length) {
    const names = filters.stageIds.map(
      (id) => meta.stages.find((s) => s.id === id)?.name ?? id,
    );
    parts.push(`Stage=${names.join("|")}`);
  }
  if (filters.assigneeIds.length) {
    const names = filters.assigneeIds.map(
      (id) => meta.assignees.find((a) => a.id === id)?.name ?? id,
    );
    parts.push(`Assignee=${names.join("|")}`);
  }
  if (filters.sourceIds.length) {
    const names = filters.sourceIds.map((id) =>
      id === "__none__" ? "No source" : meta.sources.find((s) => s.id === id)?.name ?? id,
    );
    parts.push(`Source=${names.join("|")}`);
  }
  return parts.join("; ");
}

export async function GET(request: Request) {
  const limited = checkRateLimit(request, "reports-export", 30);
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
    const formatParam = searchParams.get("format");
    const format = formatParam === "csv" ? "csv" : formatParam === "pdf" ? "pdf" : "xlsx";
    const summary = await computeReportSummary(filters, periodResult.period);

    const stamp = periodResult.period.startDate.replace(/-/g, "");
    const periodSlug = periodResult.period.type;

    if (format === "pdf") {
      const groupByLabel =
        filters.groupBy === "temperature"
          ? "Temperature"
          : filters.groupBy === "stage"
            ? "Stage"
            : "Niche";

      const pdfData: ReportPdfData = {
        period: {
          type: periodResult.period.type,
          label: summary.period.label,
          inProgress: summary.period.inProgress,
          previousLabel: summary.period.previousLabel,
        },
        historyNotice: summary.historyNotice,
        generatedAt: formatGeneratedAtColombo(),
        filterSummary: buildFilterSummary(filters, summary.meta),
        summary: summary.summary,
        breakdown: summary.breakdown,
        callsPerUser: summary.callsPerUser.map((u) => ({
          name: u.name,
          total: u.total,
          answered: u.answered,
        })),
        followUps: {
          due: summary.followUps.due,
          completed: summary.followUps.completed,
          missed: summary.followUps.missed,
          completionRate: summary.followUps.completionRate,
          reengagement: summary.followUps.reengagement,
          avgAttemptsToFirstAnswer: summary.followUps.avgAttemptsToFirstAnswer,
        },
        weekdays: summary.weekdays,
        nicheComparison: summary.nicheComparison,
        stageMovement: summary.stageMovement.map((s) => ({
          stageName: s.stageName,
          count: s.count,
        })),
        trend: {
          bucket: summary.trend.bucket,
          points: summary.trend.points.map((p) => ({
            key: p.key,
            label: p.label,
            answered: p.answered,
            unanswered: p.unanswered,
            answerRate: p.answerRate,
          })),
        },
        outcomes: summary.outcomes.map((o) => ({
          outcome: o.outcome,
          label: o.label,
          count: o.count,
          sharePct: o.sharePct,
        })),
        groupByLabel,
        hasGroupBy2: Boolean(filters.groupBy2),
      };

      const buffer = await renderToBuffer(
        React.createElement(ReportPdfDocument, { data: pdfData }) as React.ReactElement<DocumentProps>,
      );

      return new NextResponse(Buffer.from(buffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="doclink-report-${periodSlug}-${stamp}.pdf"`,
        },
      });
    }

    const leadIds = await resolveDrillLeadIds(filters, periodResult.period, "leads_contacted", {});
    let exportIds = leadIds;
    if (exportIds.length === 0) {
      const [a, b, c] = await Promise.all([
        resolveDrillLeadIds(filters, periodResult.period, "new_leads", {}),
        resolveDrillLeadIds(filters, periodResult.period, "proposals_sent", {}),
        resolveDrillLeadIds(filters, periodResult.period, "total_calls", {}),
      ]);
      exportIds = [...new Set([...a, ...b, ...c])];
    }
    const leads = await fetchDrillLeads(exportIds, 1, Math.min(5000, Math.max(exportIds.length, 1)));

    const breakdownRows = [
      ...summary.breakdown.rows.map((r) => ({
        Group: r.label,
        ...(summary.breakdown.rows.some((x) => x.label2) ? { Subgroup: r.label2 ?? "" } : {}),
        "Total calls": r.totalCalls,
        Answered: r.answered,
        Unanswered: r.unanswered,
        "Meetings booked": r.meetingsBooked,
        "Proposals sent": r.proposalsSent,
        "Portfolios sent": r.portfoliosSent,
        "Closed Won": r.closedWon,
        "Closed Lost": r.closedLost,
        Dead: r.dead,
      })),
      {
        Group: "Total",
        ...(summary.breakdown.rows.some((x) => x.label2) ? { Subgroup: "" } : {}),
        "Total calls": summary.breakdown.total.totalCalls,
        Answered: summary.breakdown.total.answered,
        Unanswered: summary.breakdown.total.unanswered,
        "Meetings booked": summary.breakdown.total.meetingsBooked,
        "Proposals sent": summary.breakdown.total.proposalsSent,
        "Portfolios sent": summary.breakdown.total.portfoliosSent,
        "Closed Won": summary.breakdown.total.closedWon,
        "Closed Lost": summary.breakdown.total.closedLost,
        Dead: summary.breakdown.total.dead,
      },
    ];

    const leadRows = leads.leads.map((l) => ({
      Priority: l.priority ?? "Unset",
      Company: l.company,
      Niche: l.niche || "No niche",
      Source: l.source,
      Contact: l.contact,
      Phone: l.phone,
      Stage: l.stage,
      "Follow-up Date": l.followUpDate,
      "Follow-up Time": l.followUpTime,
      "Days in Stage": l.daysInStage,
      "Calls Made": l.callsMade,
      Assignee: l.assignee,
      "Last Outcome": l.lastOutcomeLabel ?? "",
      "Last Contacted": l.lastContacted ?? "",
    }));

    const wb = XLSX.utils.book_new();
    const wsBreakdown = XLSX.utils.json_to_sheet(breakdownRows);
    const wsLeads = XLSX.utils.json_to_sheet(leadRows);
    XLSX.utils.book_append_sheet(wb, wsBreakdown, "Breakdown");
    XLSX.utils.book_append_sheet(wb, wsLeads, "Leads");

    if (format === "csv") {
      const csv = [
        `Report,${summary.period.label}`,
        "",
        XLSX.utils.sheet_to_csv(wsBreakdown),
        "",
        XLSX.utils.sheet_to_csv(wsLeads),
      ].join("\n");
      return new NextResponse(`\uFEFF${csv}`, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="doclink-report-${stamp}.csv"`,
        },
      });
    }

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="doclink-report-${stamp}.xlsx"`,
      },
    });
  } catch (error) {
    console.error("Reports export failed", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: "Unable to export the report. Please try again." },
      { status: 500 },
    );
  }
}
