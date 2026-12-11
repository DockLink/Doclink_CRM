import type { ReportFilters } from "@/lib/reports/filters";

/** Build AND clauses for lead filters with correctly numbered $params. */
export function buildLeadFilterSql(
  filters: ReportFilters,
  leadAlias: string,
  startAt: number,
): { sql: string; params: unknown[]; next: number } {
  const parts: string[] = [];
  const params: unknown[] = [];
  let i = startAt;

  if (filters.niches.length > 0 || filters.includeNoNiche) {
    const nicheParts: string[] = [];
    if (filters.niches.length > 0) {
      nicheParts.push(
        `lower(trim(coalesce(${leadAlias}.niche, ''))) = ANY($${i}::text[])`,
      );
      params.push(filters.niches.map((n) => n.trim().toLowerCase()));
      i += 1;
    }
    if (filters.includeNoNiche) {
      nicheParts.push(
        `(${leadAlias}.niche IS NULL OR trim(${leadAlias}.niche) = '')`,
      );
    }
    parts.push(`(${nicheParts.join(" OR ")})`);
  }

  if (filters.priorities.length > 0) {
    const hasUnset = filters.priorities.includes("unset");
    const typed = filters.priorities.filter((p) => p !== "unset");
    const pParts: string[] = [];
    if (typed.length > 0) {
      pParts.push(`${leadAlias}.priority::text = ANY($${i}::text[])`);
      params.push(typed);
      i += 1;
    }
    if (hasUnset) pParts.push(`${leadAlias}.priority IS NULL`);
    parts.push(`(${pParts.join(" OR ")})`);
  }

  if (filters.stageIds.length > 0) {
    parts.push(`${leadAlias}.stage_id = ANY($${i}::uuid[])`);
    params.push(filters.stageIds);
    i += 1;
  }

  if (filters.assigneeIds.length > 0) {
    parts.push(`${leadAlias}.assignee_id = ANY($${i}::uuid[])`);
    params.push(filters.assigneeIds);
    i += 1;
  }

  if (filters.sourceIds.length > 0 || filters.includeNoSource) {
    const sParts: string[] = [];
    if (filters.sourceIds.length > 0) {
      sParts.push(`${leadAlias}.source_id = ANY($${i}::uuid[])`);
      params.push(filters.sourceIds);
      i += 1;
    }
    if (filters.includeNoSource) sParts.push(`${leadAlias}.source_id IS NULL`);
    parts.push(`(${sParts.join(" OR ")})`);
  }

  return {
    sql: parts.length > 0 ? `AND ${parts.join(" AND ")}` : "",
    params,
    next: i,
  };
}
