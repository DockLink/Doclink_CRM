import type { FiltersState, ReportSectionId } from "@/components/reports/types";

export type PeriodTemplateConfig = {
  focus: string;
  sections: ReportSectionId[];
};

export const PERIOD_TEMPLATES: Record<FiltersState["period"], PeriodTemplateConfig> = {
  daily: {
    focus: "Daily ops snapshot",
    sections: [
      "kpiCalls",
      "followUpsDaily",
      "trend",
      "outcomes",
      "callsPerUser",
      "kpiCompactPipeline",
    ],
  },
  weekly: {
    focus: "Team performance & weekly trend",
    sections: [
      "kpiMixed",
      "trend",
      "breakdown",
      "weekdayComparison",
      "nicheComparison",
      "callsPerUser",
      "outcomes",
      "followUps",
    ],
  },
  monthly: {
    focus: "Pipeline health & stage movement",
    sections: [
      "kpiPipeline",
      "callSummarySecondary",
      "stageMovement",
      "breakdown",
      "weekdayComparison",
      "nicheComparison",
      "trend",
      "outcomes",
      "followUps",
      "reengagement",
    ],
  },
  custom: {
    focus: "Full custom-range report",
    sections: [
      "kpiMixed",
      "breakdown",
      "trend",
      "outcomes",
      "callsPerUser",
      "followUps",
      "stageMovement",
    ],
  },
};

export function templateFor(period: FiltersState["period"]): PeriodTemplateConfig {
  return PERIOD_TEMPLATES[period];
}
