/** Call-log outcomes shown in Log Call (and report outcome breakdown). */
export const CALL_OUTCOMES = [
  "answered",
  "no_answer",
  "try_again",
  "callback_requested",
  "proposal_discussed",
  "meeting_set",
  "portfolio_sent",
] as const;

export type CallOutcome = (typeof CALL_OUTCOMES)[number];

/** Activities that are not counted as calls (dashboard / RPT). */
export const NON_CALL_OUTCOMES = [
  "closed_lost",
  "follow_up_scheduled",
  "proposal_sent",
] as const;

export const UNANSWERED_OUTCOME = "no_answer";

export const ANSWERED_OUTCOMES = CALL_OUTCOMES.filter((o) => o !== UNANSWERED_OUTCOME);

export const OUTCOME_LABELS: Record<string, string> = {
  answered: "Answered",
  no_answer: "No Answer",
  try_again: "Try Again",
  callback_requested: "Callback Requested",
  proposal_discussed: "Proposal Discussed",
  meeting_set: "Meeting Set",
  portfolio_sent: "Portfolio Sent",
};

export const CLOSED_WON = "Closed Won";
export const CLOSED_LOST = "Closed Lost";
export const DEAD_LEAD = "Dead Lead";
export const MEETING_BOOKED = "Meeting Booked";
export const TRY_AGAIN = "Try Again";

export const PRIORITY_LABELS: Record<string, string> = {
  hot: "Hot",
  warm: "Warm",
  cold: "Cold",
  unset: "Unset",
};

export type ReportGroupBy = "niche" | "temperature" | "stage";

export type ReportMetricKey =
  | "total_calls"
  | "answered"
  | "unanswered"
  | "meetings_booked"
  | "proposals_sent"
  | "portfolios_sent"
  | "closed_won"
  | "closed_lost"
  | "dead"
  | "new_leads"
  | "never_called"
  | "leads_contacted"
  | "followups_due"
  | "followups_completed"
  | "followups_missed"
  | "reengaged"
  | "outcome";
