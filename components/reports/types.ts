import type { ReportGroupBy, ReportMetricKey } from "@/lib/reports/constants";
import type { TrendBucket } from "@/lib/report-period";

export type MetricCard = { value: number; previous: number | null; changePct: number | null };

export type NicheComparisonRow = {
  key: string;
  label: string;
  totalCalls: number;
  answered: number;
  unanswered: number;
  answerRate: number;
  meetingsBooked: number;
  meetingRate: number;
  proposalsSent: number;
  rankable: boolean;
  isBest: boolean;
};

export type FollowRow = {
  id: string;
  leadId: string;
  company: string;
  contact: string;
  scheduledFor: string;
  scheduledLabel: string;
  kind: string;
};

export type WeekdayReportRow = {
  key: number;
  label: string;
  totalCalls: number;
  answered: number;
  unanswered: number;
  answerRate: number;
  meetingsSet: number;
  followUpsDue: number;
  followUpsCompleted: number;
  followUpsMissed: number;
  followUpCompletionRate: number;
};

export type DrillLead = {
  id: string;
  priority: string | null;
  company: string;
  niche: string;
  source: string;
  contact: string;
  phone: string;
  stage: string;
  stageColor: string;
  followUpDate: string;
  followUpTime: string;
  daysInStage: number;
  callsMade: number;
  assignee: string;
  lastOutcomeLabel: string | null;
  lastContacted: string | null;
  neverCalled: boolean;
};

export type ReportSummary = {
  period: {
    type: string;
    label: string;
    startDate: string;
    endDate: string;
    inProgress: boolean;
    previousLabel: string;
  };
  historyNotice: string;
  historyGoLive: string;
  summary: Record<string, MetricCard>;
  breakdown: {
    rows: Array<{
      key: string;
      label: string;
      key2: string | null;
      label2: string | null;
      totalCalls: number;
      answered: number;
      unanswered: number;
      answerRate: number;
      meetingsBooked: number;
      proposalsSent: number;
      portfoliosSent: number;
      closedWon: number;
      closedLost: number;
      dead: number;
      outcomeCounts: Record<string, number>;
    }>;
    total: {
      totalCalls: number;
      answered: number;
      unanswered: number;
      answerRate: number;
      meetingsBooked: number;
      proposalsSent: number;
      portfoliosSent: number;
      closedWon: number;
      closedLost: number;
      dead: number;
      outcomeCounts: Record<string, number>;
    };
  };
  trend: {
    bucket: TrendBucket;
    points: Array<{
      key: string;
      label: string;
      answered: number;
      unanswered: number;
      answerRate: number;
    }>;
  };
  weekdays: WeekdayReportRow[];
  nicheComparison: NicheComparisonRow[];
  outcomes: Array<{
    outcome: string;
    label: string;
    count: number;
    previous: number;
    changePct: number | null;
    sharePct: number;
  }>;
  callsPerUser: Array<{ userId: string; name: string; total: number; answered: number }>;
  stageMovement: Array<{ stageId: string; stageName: string; count: number }>;
  stageSnapshot: Array<{ stageId: string; stageName: string; count: number }>;
  followUps: {
    due: number;
    completed: number;
    missed: number;
    completionRate: number;
    upcoming: number;
    lists: {
      today: FollowRow[];
      upcoming: FollowRow[];
      missed: FollowRow[];
    };
    reengagement: { previouslyUnanswered: number; reengaged: number; rate: number };
    avgAttemptsToFirstAnswer: number | null;
    deadLeads: Array<{ leadId: string; company: string; attempts: number }>;
  };
  meta: {
    stages: Array<{ id: string; name: string }>;
    assignees: Array<{ id: string; name: string }>;
    niches: Array<{ key: string; label: string }>;
    sources: Array<{ id: string; name: string }>;
    priorities: Array<{ key: string; label: string }>;
  };
  empty: boolean;
};

export type FiltersState = {
  period: "daily" | "weekly" | "monthly" | "custom";
  date: string;
  start: string;
  end: string;
  niches: string[];
  priorities: string[];
  stageIds: string[];
  assigneeIds: string[];
  sourceIds: string[];
  groupBy: "niche" | "temperature" | "stage";
  groupBy2: "" | "niche" | "temperature" | "stage";
};

export type OpenDrill = (
  metric: ReportMetricKey,
  title: string,
  extra?: {
    groupBy?: ReportGroupBy;
    groupKey?: string;
    groupKey2?: string;
    outcome?: string;
    bucketType?: TrendBucket;
    bucketKey?: string;
  },
) => void;

export type ReportSectionId =
  | "kpiCalls"
  | "kpiPipeline"
  | "kpiMixed"
  | "kpiCompactPipeline"
  | "followUpsDaily"
  | "followUps"
  | "reengagement"
  | "trend"
  | "outcomes"
  | "breakdown"
  | "callsPerUser"
  | "stageMovement"
  | "callSummarySecondary"
  | "nicheComparison"
  | "weekdayComparison";
