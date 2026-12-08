# DocLink CRM – Reports & Analytics Module: Requirements

**Project:** DocLink CRM (existing system, SRS v1.0)
**New section:** Reports & Analytics
**Access:** Admin and Superadmin
**Timezone:** Stored in UTC, displayed and grouped in Sri Lanka Standard Time (UTC+5:30), per FR-106
**Source document:** DocLink CRM SRS v1.0 (June 2026). Terms such as lead, stage, priority, niche, activity and follow-up follow that document.

> Requirement IDs in this document use the prefix **RPT-** so they do not clash with the FR- numbers in the SRS.

---

## 1. Purpose

Give the sales team and management a clear picture of calling activity and pipeline results for any day, week or month. Reports must be broken down by **lead temperature (Hot / Warm / Cold)**, **pipeline stage** and **niche**.

**Example:** while contacting leads in the **Hotel** niche, the user opens a report and sees how many calls were answered, how many were not answered, how many meetings were booked, and so on, for the chosen day, week or month.

---

## 2. Scope

### 2.1 In scope

- Daily, weekly and monthly reports, plus a custom date range
- Breakdown by lead temperature, stage and niche (alone or combined)
- Call outcome metrics
- Pipeline movement metrics (proposals, meetings, wins, losses, dead leads)
- Follow-up and re-engagement metrics
- Drill-down from any number to the list of leads behind it
- Comparison with the previous period

### 2.2 Out of scope (SRS Section 17 future items, do not build)

- Email, WhatsApp or SMS delivery of reports (SRS FR-105: in-app only)
- PDF report generation and printing
- AI-based lead scoring
- Multiple pipelines
- Calendar integration

---

## 3. Access Control

| Role | Reports section |
|---|---|
| Superadmin | Full access |
| Admin | Full access |
| Any other / unauthenticated | Blocked |

- **RPT-001** The Reports section and its menu item are visible to Admin and Superadmin only.
- **RPT-002** Access is enforced **on the server side** for every report API endpoint and direct URL, not just in the frontend (SRS 15.2). Unauthenticated requests return HTTP 401; unauthorised roles return HTTP 403.
- **RPT-003** Reports are **read-only**. They never edit leads, call logs or stages. Call logs stay immutable (SRS 15.3).
- **RPT-004** Because both roles can already view all leads (SRS 4.2), reports cover **all leads** for both roles.

> See Open Question Q1 about per-user (team) breakdowns, which the SRS currently limits to Superadmin.

---

## 4. Definitions

| Term | Meaning in reports |
|---|---|
| **Lead temperature** | The lead's `priority` field: Hot, Warm or Cold. Leads with no priority are shown as **Unset**. |
| **Stage** | The lead's current pipeline stage (the 9 defaults plus any the Superadmin adds). |
| **Niche** | The lead's `niche` field (e.g. Hotel, F&B, Construction). Leads with no niche are shown as **No niche**. |
| **Call** | One Call Log entry (an `activities` row). |
| **Call outcome** | The six outcomes currently in the system: Answered, No Answer, Callback Requested, Proposal Discussed, Meeting Set, Portfolio Sent. |
| **Answered call** | A call where the lead was reached: Answered, Callback Requested, Proposal Discussed, Meeting Set, Portfolio Sent. |
| **Unanswered call** | A call where the lead was not reached: No Answer. |
| **Meeting booked** | A lead that moved into the **Meeting Booked** stage, or a call logged with the **Meeting Set** outcome, within the period. Each lead is counted once per period. |
| **Proposal sent** | A lead whose `proposalSentDate` falls in the period. |
| **Missed follow-up** | Follow-up date and time passed with no logged activity (FR-104). |

> The "answered / unanswered" grouping is an assumption based on the six current outcomes. See Open Question Q6 to confirm that Portfolio Sent and Callback Requested count as answered.
>
> The SRS lists a *Voicemail Left* outcome, but the system does not currently have it. Reports follow the outcomes in the system. If outcomes are added or renamed later, the outcome breakdown must pick them up automatically.

---

## 5. Report Periods

- **RPT-010** Four report types: **Daily**, **Weekly**, **Monthly**, **Custom range**.
- **RPT-011** The user picks the exact period with a date control:
  - Daily: any single date (default: today)
  - Weekly: any week, Monday to Sunday (default: current week)
  - Monthly: any calendar month (default: current month)
  - Custom range: any start date and end date (default: last 7 days)
- **RPT-012** Period boundaries are calculated in **Sri Lanka time**. A call logged at 11:30 PM SLT belongs to that SLT day, even though it is a different day in UTC.
- **RPT-013** Current periods (today, this week, this month) show data up to the moment the report is opened, and are labelled "in progress".
- **RPT-014** Every report shows the selected period clearly (for example `Monthly report: November 2026` or `Custom report: 01/11/2026 to 15/11/2026`).
- **RPT-015** Custom range rules:
  - Start and end dates are both required, and the start date cannot be after the end date.
  - Both dates are included in the report (start at 00:00 SLT, end at 23:59 SLT).
  - Future end dates are allowed but the report is labelled "in progress".
  - The maximum range is **12 months**, to keep reports fast. A longer range shows a clear message asking the user to shorten it (see Q7).
  - The comparison period is the **same number of days immediately before** the start date.
  - Quick presets are offered: Last 7 days, Last 30 days, Last 90 days, This year.

---

## 6. Filters and Groupings

### 6.1 Filters

| Filter | Options |
|---|---|
| Period type and date | Daily / Weekly / Monthly + date picker, or Custom range (start and end date) |
| Niche | Multi-select from existing niches (includes "No niche") |
| Lead temperature | Hot / Warm / Cold / Unset (multi-select) |
| Stage | Multi-select from active stages |
| Assignee | Multi-select from users |
| Source | Multi-select from lead sources (optional) |

- **RPT-020** Filters can be combined. All numbers on the screen respect the active filters.
- **RPT-021** A **Clear filters** action resets to the defaults.
- **RPT-022** The selected filters stay in the URL so a report view can be reopened or shared with another Admin or Superadmin.

### 6.2 Group by

- **RPT-023** The main breakdown table can be grouped by **Niche**, **Lead temperature**, or **Stage**. The user can switch the grouping without changing the filters.
- **RPT-024** An optional second grouping (for example Niche, then Temperature inside each niche) is available.
- **RPT-025** Each grouped table has a **Total** row.

---

## 7. Metrics

### 7.1 Call activity

| Metric | Description |
|---|---|
| Total calls | Number of call logs in the period |
| Leads contacted | Distinct leads with at least one call in the period |
| Answered calls | Calls with an "answered" outcome (see Section 4) |
| Unanswered calls | Calls with an "unanswered" outcome |
| Answer rate | Answered calls ÷ Total calls × 100 |
| Outcome breakdown | Count for each outcome: Answered, No Answer, Callback Requested, Proposal Discussed, Meeting Set, Portfolio Sent |
| Calls per user | Total calls per assignee / caller (see Q1) |

### 7.2 Pipeline results

| Metric | Description |
|---|---|
| New leads added | Leads created in the period (import or manual) |
| Leads never called | Leads with no call logged (still no activity) |
| Proposals sent | Leads with `proposalSentDate` in the period |
| Portfolios sent | Distinct leads with a **Portfolio Sent** call outcome in the period |
| Meetings booked | See Section 4 |
| Closed Won | Leads moved to Closed Won in the period |
| Closed Lost | Leads moved to Closed Lost in the period |
| Dead leads | Leads moved to Dead in the period |
| Win rate | Closed Won ÷ (Closed Won + Closed Lost) × 100 (same formula as the dashboard) |
| Stage movement | Leads that entered each stage during the period |
| Current stage snapshot | Lead count per stage at the end of the period |

### 7.3 Follow-up and re-engagement

| Metric | Description |
|---|---|
| Follow-ups due | Follow-ups scheduled to fall in the period |
| Follow-ups completed | Due follow-ups where a call was logged on or after the scheduled time |
| Follow-ups missed | Due follow-ups with no activity (FR-104) |
| Follow-up completion rate | Completed ÷ Due × 100 |
| Upcoming follow-ups | Follow-ups scheduled after the period, next 7 days |
| Re-engaged leads | Leads that had an unanswered outcome earlier and an answered outcome in this period |
| Re-engagement rate | Re-engaged leads ÷ leads that were previously unanswered × 100 |
| Average attempts to first answer | Average number of calls before a lead first answered |
| Leads reaching Dead | Leads marked Dead in the period, with the number of attempts made |

---

## 8. Report Screen Layout

The Reports page has these parts, top to bottom:

1. **Filter bar:** period type, date picker and the filters in Section 6.
2. **Summary cards:** Total calls, Answered, Unanswered, Answer rate, Meetings booked, Proposals sent, Portfolios sent, Closed Won, Closed Lost, Dead.
3. **Comparison:** each card shows the change against the previous period (for example "+12% vs last week"). Previous period means the day before, the previous week, the previous month, or (for a custom range) the same number of days immediately before the start date.
4. **Breakdown table:** grouped by Niche, Temperature or Stage (Section 6.2) with the metrics from 7.1 and 7.2 as columns.
5. **Trend chart:** calls answered vs unanswered over the period (by hour for daily; by day for weekly, monthly and custom ranges up to 31 days; by week for longer custom ranges).
6. **Outcome breakdown:** the six call outcomes (Answered, No Answer, Callback Requested, Proposal Discussed, Meeting Set, Portfolio Sent) as a bar or donut chart.
7. **Weekday comparison (weekly and monthly):** Monday through Friday call volume, answer rate and Meeting Set outcomes, plus follow-ups scheduled, completed and missed by scheduled weekday. Graphs compare weekday call and follow-up activity and clearly identify the busiest and best-performing call days.
8. **Follow-up and re-engagement section:** Section 9.
9. **Leads section:** Section 10.

The monthly niche comparison explicitly identifies the best-performing niche by answer rate (minimum 10 calls to rank) and compares its calls, meetings and proposals with other niches.

- **RPT-030** Empty results show a friendly "No data for this period" message, not a blank screen or an error.
- **RPT-031** The report loads within **2 seconds** for up to 1,000 leads (SRS 15.1) and supports at least 10 concurrent users.
- **RPT-032** The page is optimised for desktop and laptop (SRS 15.5).

### 8.1 Worked example: Hotel niche, weekly report

Filters: Niche = Hotel, Period = Weekly.

| Niche | Temperature | Total calls | Answered | Unanswered | Answer rate | Meetings booked | Proposals sent |
|---|---|---|---|---|---|---|---|
| Hotel | Hot | 12 | 9 | 3 | 75% | 3 | 2 |
| Hotel | Warm | 20 | 10 | 10 | 50% | 1 | 1 |
| Hotel | Cold | 25 | 7 | 18 | 28% | 0 | 0 |
| Hotel | Unset | 5 | 1 | 4 | 20% | 0 | 0 |
| **Total** | | **62** | **27** | **35** | **44%** | **4** | **3** |

*(Numbers are illustrative only.)*

---

## 9. Follow-up (Re-engagement) Section

Structured the same way as the SRS Follow-ups view (Section 8.3), but summarised for the selected period and filters.

| Block | Content |
|---|---|
| **Today's follow-ups** | Shown on daily or current-period reports. Lead, company, time. Sorted by time, earliest first. |
| **Upcoming follow-ups** | Future follow-ups, sorted by date then time. |
| **Missed follow-ups** | Date and time passed with no activity. Highlighted in red. |
| **Re-engagement summary** | Metrics from 7.3: re-engaged leads, re-engagement rate, average attempts to first answer. |

- **RPT-040** Each block shows a count and a short list. Clicking a count or row opens the full lead detail panel.
- **RPT-041** Follow-ups respect the same filters (niche, temperature, stage, assignee).
- **RPT-042** Re-engagement is based on lead history: a lead is "re-engaged" when a No Answer outcome (or a lead in the Try Again stage) is followed by an answered outcome.

---

## 10. Leads Section (Drill-down)

- **RPT-050** Clicking any number in the summary cards, breakdown table or charts opens a **lead list** showing exactly the leads behind that number.
- **RPT-051** The lead list uses the same columns as the SRS List view: Priority, Company, Niche, Source, Contact, Phone, Stage, Follow-up Date, Follow-up Time, Days in Stage, Calls Made, Assignee. It also shows the **last call outcome** and the **last contacted** time.
- **RPT-052** The lead list is searchable by company, contact, phone and niche, and is paginated for large result sets.
- **RPT-053** Clicking a row opens the Lead Detail Panel.
- **RPT-054** Overdue, today's and never-called leads use the same highlighting as the List view.

---

## 11. Export

- **RPT-060** The user can export the current report view (applied filters, selected period) to **Excel / CSV**.
- **RPT-061** The export contains the breakdown table and the lead list for the current filters.
- **RPT-062** Exports follow the same server-side access control as the report.

> The SRS limits data export to Superadmin. See Open Question Q2.

---

## 12. Data and Technical Requirements

### 12.1 Data already available (SRS Section 14)

- `activities`: outcome, notes, logged_by, created_at (call counts and outcomes)
- `leads`: priority, niche, stage_id, assignee_id, proposal_sent_date, stage_changed_at, last_activity_at, follow_up_date, follow_up_time, created_at

### 12.2 Gaps that need new data

| Gap | Why it matters | Proposed solution |
|---|---|---|
| Stage history | `leads.stage_changed_at` only holds the **latest** change. Reports such as "meetings booked this week" or "Closed Won this month" need every stage change with its date. | New `lead_stage_history` table: lead_id, from_stage_id, to_stage_id, changed_by, changed_at. Written on every stage change. |
| Follow-up history | Only the next follow-up is stored and it is overwritten. "Follow-ups due / completed / missed in a past period" cannot be answered without history. | New `lead_followups` table: lead_id, scheduled_for, created_by, created_at, completed_at (nullable). Missed and completed are derived from it. |
| Niche consistency | Niche is free text. "Hotel", "Hotels" and "hotel" would be reported as three niches. | Group case-insensitively and trimmed at minimum. Consider a managed niche list (see Q3). |
| Backfill | Existing leads have no history. | Reports are accurate from the go-live date. For older leads, stage and follow-up metrics are marked "history not available before DD/MM/YYYY". |

### 12.3 Technical rules

- **RPT-070** All report calculations run on the server (SQL aggregation), not by loading all leads into the browser.
- **RPT-071** Add database indexes on the fields reports filter and group by (activity created_at, lead_id, niche, priority, stage_id, assignee_id).
- **RPT-072** Money is not involved. Percentages are shown to the nearest whole number; counts are integers.
- **RPT-073** Data is read from the relational database only. No browser storage (SRS Section 3).
- **RPT-074** Dates are displayed in the app's existing format, in Sri Lanka time.
- **RPT-075** Errors show a friendly message, not a raw stack trace (SRS 15.4).

---

## 13. Navigation

- **RPT-080** A new **Reports** item is added to the main navigation, visible to Admin and Superadmin only.
- **RPT-081** The existing Dashboard stays as the quick overview. Reports is the detailed, filterable view and does not replace it.

---

## 14. Decisions and Open Questions

### 14.1 Decisions made

| Topic | Decision |
|---|---|
| Call outcomes | The system currently has six outcomes: Answered, No Answer, Callback Requested, Proposal Discussed, Meeting Set, Portfolio Sent. Reports use these. |
| Custom date range | **Yes.** Included alongside daily, weekly and monthly (RPT-015). |

### 14.2 Open questions

| # | Question | Suggested default |
|---|---|---|
| Q1 | The SRS makes team analytics (calls per user, conversion per user) **Superadmin only**. Should Admins see per-user breakdowns in Reports, or only totals? | Admins see all report data, including per-user numbers, since both roles already see all leads. |
| Q2 | Can **Admins export** reports, given export is Superadmin-only in the SRS? | Yes for report exports; the full lead data export in Settings stays Superadmin-only. |
| Q3 | Should niches become a **managed list** (like lead sources) to avoid spelling variants? | Yes, with case-insensitive matching until then. |
| Q4 | Does the week start on **Monday** or Sunday? | Monday to Sunday. |
| Q5 | Should "meetings booked" count the stage change, the Meeting Set outcome, or either? | Either, counted once per lead per period. |
| Q6 | Please confirm the answered / unanswered grouping: are **Portfolio Sent** and **Callback Requested** answered calls? | Both count as answered. Only No Answer is unanswered. |
| Q7 | Is the 12 month maximum for a custom range acceptable? | Yes. |
