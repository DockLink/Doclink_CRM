import type { Priority, Prisma } from "../../generated/prisma/client";
import type { ReportGroupBy } from "@/lib/reports/constants";

export type ReportFilters = {
  niches: string[];
  includeNoNiche: boolean;
  priorities: Array<Priority | "unset">;
  stageIds: string[];
  assigneeIds: string[];
  sourceIds: string[];
  includeNoSource: boolean;
  groupBy: ReportGroupBy;
  groupBy2: ReportGroupBy | null;
};

function multi(param: string | null): string[] {
  if (!param?.trim()) return [];
  return [...new Set(param.split(",").map((v) => v.trim()).filter(Boolean))];
}

export function parseReportFilters(searchParams: URLSearchParams): ReportFilters {
  const nichesRaw = multi(searchParams.get("niche"));
  const includeNoNiche = nichesRaw.includes("__none__") || nichesRaw.includes("No niche");
  const niches = nichesRaw.filter((n) => n !== "__none__" && n !== "No niche");

  const prioritiesRaw = multi(searchParams.get("priority"));
  const priorities = prioritiesRaw.filter(
    (p): p is Priority | "unset" =>
      p === "hot" || p === "warm" || p === "cold" || p === "unset",
  );

  const sourceRaw = multi(searchParams.get("sourceId"));
  const includeNoSource = sourceRaw.includes("__none__");
  const sourceIds = sourceRaw.filter((id) => id !== "__none__");

  const groupByRaw = (searchParams.get("groupBy") || "niche").toLowerCase();
  const groupBy: ReportGroupBy =
    groupByRaw === "temperature" || groupByRaw === "stage" ? groupByRaw : "niche";

  const groupBy2Raw = (searchParams.get("groupBy2") || "").toLowerCase();
  const groupBy2: ReportGroupBy | null =
    groupBy2Raw === "niche" || groupBy2Raw === "temperature" || groupBy2Raw === "stage"
      ? groupBy2Raw
      : null;

  return {
    niches,
    includeNoNiche,
    priorities,
    stageIds: multi(searchParams.get("stageId")),
    assigneeIds: multi(searchParams.get("assigneeId")),
    sourceIds,
    includeNoSource,
    groupBy,
    groupBy2: groupBy2 && groupBy2 !== groupBy ? groupBy2 : null,
  };
}

/** Prisma where clause for Lead filters used across report queries. */
export function leadFilterWhere(filters: ReportFilters): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = {};

  if (filters.niches.length > 0 || filters.includeNoNiche) {
    const nicheOr: Prisma.LeadWhereInput[] = [];
    if (filters.niches.length > 0) {
      nicheOr.push({
        OR: filters.niches.map((n) => ({
          niche: { equals: n, mode: "insensitive" as const },
        })),
      });
      // Also match trimmed variants via raw later; for Prisma use contains-insensitive exact list
    }
    if (filters.includeNoNiche) {
      nicheOr.push({ niche: null }, { niche: "" });
    }
    where.OR = nicheOr;
  }

  if (filters.priorities.length > 0) {
    const hasUnset = filters.priorities.includes("unset");
    const typed = filters.priorities.filter((p): p is Priority => p !== "unset");
    const priorityOr: Prisma.LeadWhereInput[] = [];
    if (typed.length > 0) priorityOr.push({ priority: { in: typed } });
    if (hasUnset) priorityOr.push({ priority: null });
    if (priorityOr.length === 1) Object.assign(where, priorityOr[0]);
    else if (priorityOr.length > 1) {
      where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), { OR: priorityOr }];
    }
  }

  if (filters.stageIds.length > 0) {
    where.stageId = { in: filters.stageIds };
  }

  if (filters.assigneeIds.length > 0) {
    where.assigneeId = { in: filters.assigneeIds };
  }

  if (filters.sourceIds.length > 0 || filters.includeNoSource) {
    const sourceOr: Prisma.LeadWhereInput[] = [];
    if (filters.sourceIds.length > 0) sourceOr.push({ sourceId: { in: filters.sourceIds } });
    if (filters.includeNoSource) sourceOr.push({ sourceId: null });
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
      { OR: sourceOr },
    ];
  }

  return where;
}

export function nicheKey(niche: string | null | undefined): string {
  const trimmed = (niche ?? "").trim();
  return trimmed ? trimmed.toLowerCase() : "__none__";
}

export function nicheLabel(niche: string | null | undefined): string {
  const trimmed = (niche ?? "").trim();
  return trimmed || "No niche";
}

export function temperatureKey(priority: string | null | undefined): string {
  return priority ?? "unset";
}

export function temperatureLabel(priority: string | null | undefined): string {
  if (priority === "hot") return "Hot";
  if (priority === "warm") return "Warm";
  if (priority === "cold") return "Cold";
  return "Unset";
}
