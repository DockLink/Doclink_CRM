"use client";

import type { Dispatch, ReactNode, SetStateAction } from "react";
import type { FiltersState, OpenDrill, ReportSectionId, ReportSummary } from "@/components/reports/types";
import { templateFor } from "@/components/reports/templates";
import {
  SectionBreakdown,
  SectionCallSummarySecondary,
  SectionCallsPerUser,
  SectionFollowUps,
  SectionFollowUpsDaily,
  SectionKpiCalls,
  SectionKpiCompactPipeline,
  SectionKpiMixed,
  SectionKpiPipeline,
  SectionNicheComparison,
  SectionOutcomes,
  SectionReengagement,
  SectionStageMovement,
  SectionTrend,
  SectionWeekdayComparison,
} from "@/components/reports/ReportSections";

export function PeriodTemplate({
  data,
  filters,
  setFilters,
  openDrill,
}: {
  data: ReportSummary;
  filters: FiltersState;
  setFilters: Dispatch<SetStateAction<FiltersState>>;
  openDrill: OpenDrill;
}) {
  const { sections } = templateFor(filters.period);

  const renderSection = (id: ReportSectionId) => {
    switch (id) {
      case "kpiCalls":
        return <SectionKpiCalls key={id} data={data} openDrill={openDrill} />;
      case "kpiPipeline":
        return <SectionKpiPipeline key={id} data={data} openDrill={openDrill} />;
      case "kpiMixed":
        return <SectionKpiMixed key={id} data={data} openDrill={openDrill} />;
      case "kpiCompactPipeline":
        return <SectionKpiCompactPipeline key={id} data={data} openDrill={openDrill} />;
      case "followUpsDaily":
        return <SectionFollowUpsDaily key={id} data={data} openDrill={openDrill} />;
      case "followUps":
        return <SectionFollowUps key={id} data={data} openDrill={openDrill} />;
      case "reengagement":
        return <SectionReengagement key={id} data={data} openDrill={openDrill} />;
      case "trend":
        return <SectionTrend key={id} data={data} openDrill={openDrill} />;
      case "outcomes":
        return <SectionOutcomes key={id} data={data} openDrill={openDrill} />;
      case "breakdown":
        return (
          <SectionBreakdown
            key={id}
            data={data}
            filters={filters}
            setFilters={setFilters}
            openDrill={openDrill}
          />
        );
      case "nicheComparison":
        return <SectionNicheComparison key={id} data={data} openDrill={openDrill} />;
      case "weekdayComparison":
        return <SectionWeekdayComparison key={id} data={data} />;
      case "callsPerUser":
        return <SectionCallsPerUser key={id} data={data} />;
      case "stageMovement":
        return <SectionStageMovement key={id} data={data} />;
      case "callSummarySecondary":
        return <SectionCallSummarySecondary key={id} data={data} openDrill={openDrill} />;
      default:
        return null;
    }
  };

  // Pair trend+outcomes side-by-side when consecutive
  const nodes: ReactNode[] = [];
  for (let i = 0; i < sections.length; i++) {
    const id = sections[i];
    const next = sections[i + 1];
    if (id === "trend" && next === "outcomes") {
      nodes.push(
        <div
          key="charts"
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}
        >
          {renderSection("trend")}
          {renderSection("outcomes")}
        </div>,
      );
      i++;
      continue;
    }
    if (id === "callsPerUser" && next === "followUps") {
      nodes.push(
        <div
          key="team"
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}
        >
          {renderSection("callsPerUser")}
          {renderSection("followUps")}
        </div>,
      );
      i++;
      continue;
    }
    if (id === "callsPerUser" && next === "outcomes") {
      nodes.push(
        <div
          key="user-outcomes"
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}
        >
          {renderSection("callsPerUser")}
          {renderSection("outcomes")}
        </div>,
      );
      i++;
      continue;
    }
    nodes.push(renderSection(id));
  }

  return <div className="flex flex-col gap-4">{nodes}</div>;
}
