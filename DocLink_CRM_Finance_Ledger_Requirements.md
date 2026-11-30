# DocLink CRM – Finance Ledger Module: Requirements

**Project:** DocLink CRM (existing system)
**New section:** Finance (Ledger)
**Access:** Super Admin only
**Currency:** LKR (currency field ready for future use)
**Date format:** DD/MM/YYYY, Sri Lanka time (Asia/Colombo)

---

## 1. Ledger

One ledger holds all company accounts.

### 1.1 Entry fields

| Field | Type / Rule | Required |
|---|---|---|
| Date | Date | Yes |
| Account | Dropdown (HNB Savings, HNB Current, BOC) | Yes |
| Type | Income / Expense / Transfer | Yes |
| Category | From Income or Expense category list | Yes |
| Party | Client, employee, contractor or vendor | Yes |
| Contact person | Text | No |
| Description | Text | No |
| Amount | Exact decimal, greater than 0 | Yes |
| Recurring | Yes / No | Yes (default No) |
| Invoice link | Link to an invoice | No |
| Related client / project | Link | No |
| Receipt | File upload | No |
| Paid personally, reimburse me | Yes / No | Yes (default No) |

### 1.2 Party

- Autocompletes from existing **clients** in the CRM.
- Also autocompletes from a separate list of **employees, contractors and vendors**, which the user can add to (including inline while creating an entry).

### 1.3 Categories

- Separate category lists for **Income** and **Expense**.
- Editable in **Settings**.

### 1.4 Validation

- Amount must be above zero.
- Date is required.
- A date more than 30 days in the future is **flagged and requires confirmation**.
- Category and party are required.

### 1.5 Ledger screen

- **Filters:** month, account, category, party, type, recurring, reimbursable.
- **Search** and **sorting**.
- **Totals** for whatever is currently filtered.
- **Pagination**; must stay fast with thousands of rows.
- **Saved filters**, so views such as "This month's income" can be kept and reused.

### 1.6 Bulk actions

- Select several rows, then: change category, change party, change account, or mark as reconciled.
- Every bulk change is recorded in the history.

---

## 2. Accounts and Balances

- Three accounts in a dropdown: **HNB Savings, HNB Current, BOC**.
- Each account has an **opening balance** and an **opening date**.
- The system calculates the **running balance** itself.
- A **total across accounts** is shown.
- **Transfers** between accounts change balances but do **not** count as income or expense.

---

## 3. Reconciliation

- Each entry can be marked **Reconciled** (matched to the bank statement).
- **Month-end screen per account** showing:
  - System balance
  - Balance typed in from the bank statement
  - Difference
  - List of unreconciled entries

---

## 4. Recurring

- Recurring entries are flagged.
- New page: **Expected this month**, listing recurring income and payments that are **not yet in the ledger** (for example, a retainer that has not come in by its due day).

---

## 5. Reimbursements and Refunds

### 5.1 Reimbursements

- Entries flagged "paid personally" have a status: **Owed** or **Reimbursed**, with the reimbursed date.
- The summary shows the **total owed to the user**.

### 5.2 Refunds

- Refunds are recorded under their **own category**.
- Each refund is **linked to the original entry**.
- Refunds must not distort income figures.

---

## 6. Invoices

- Recording a payment on an invoice **automatically creates a ledger income entry** (no double entry).
- **Late fees** collected go to their own category.
- **Partial payments** create one ledger entry per payment.

---

## 7. Summary and Dashboard

### 7.1 Monthly summary

- Income, expenses and net.
- Broken down by category and by account.

### 7.2 Dashboard cards

- Cash position per account
- This month's income vs expenses
- Outstanding invoices
- Top clients by income
- Expense breakdown by category

### 7.3 Export

- Export to **Excel** for any applied filter.

---

## 8. Control and Security

| Area | Requirement |
|---|---|
| Access | **Super Admin only**: page, export, import and direct URLs. Test that every other role is blocked. |
| Deletion | Nothing is hard-deleted. Deleting marks the entry **Void**, recording who and when. |
| History | Every entry has an **edit history** view (who changed what, and when). |
| Month locking | Once a month is closed, its entries cannot be edited or voided unless a Super Admin **unlocks** it and gives a **reason**, which is recorded. |
| Password re-entry | Required before: an **import**, an **undo of an import**, and a **month unlock**. |
| Money storage | Exact **decimals**, not floating point. |
| Currency | LKR only for now; a **currency field** is ready for later. |
| Dates | Displayed **DD/MM/YYYY**, **Sri Lanka time**. |

---

## 9. Excel Import (Most Important)

### 9.1 Flow

1. **Download template** button.
2. Upload **.xlsx or .csv**.
3. **Column mapping screen**: the file's own headers map to system fields. The mapping is **remembered** for next time.
4. **Preview** before saving, with row-by-row flags.
5. Import valid rows; list flagged rows so they can be fixed and re-imported.
6. Show a **summary**: imported, skipped, and why.

### 9.2 Source file conventions

- Separate **Amount In** and **Amount Out** columns, converted to **one amount plus a type** (Income / Expense).
- An **account-type column** with **S** or **C** (Savings / Current).
- Dates in **DD/MM/YYYY**.

### 9.3 Row-level checks in the preview

| # | Check | Handling |
|---|---|---|
| 1 | Unreadable date | Flag |
| 2 | Unrealistic date (e.g. years in the future) | Flag |
| 3 | Blank amount | Flag |
| 4 | Both Amount In and Amount Out filled | Flag |
| 5 | Unknown category | Flag; offer to **create** or **map** |
| 6 | Unknown party | Flag; offer to **create** or **match** |
| 7 | Missing party | Flag |

### 9.4 Duplicate detection

- A duplicate is the same **date + amount + description**.
- Lets the user import only the **new rows** each month while the Excel sheet is still in use.

### 9.5 Batches and undo

- Every import is **one batch**.
- An **Undo** button reverses the **whole batch** (password required).

### 9.6 Test data

- Create a **dummy file of about 40 fake rows** containing **every problem above** (plus duplicates) and use it for testing.

---

## 10. Not Now (Do Not Build Yet)

- Subscriptions
- Payroll
- Contractor payments
- Targets
