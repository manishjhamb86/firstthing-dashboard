# Menu names audit — Deals, Inventory, Settings

Code audit only. Paths are relative to the repo root (`/Users/yugeshmkumar/Work/Projects/Code/firsthing-dashboard`). The menu is defined in `src/components/app-shell.tsx` (Deals lines ~164–173, Inventory ~186–194, Settings ~195–197). Settings sections are in `src/lib/settings-sections.ts`. Old-name jump keywords are in `OLD_NAMES` in `app-shell.tsx` (~201–214).

## Does each label describe the page's main job in words the team uses?

### Takeaway
Most labels match the page's own title exactly. The mismatches are small:
- three pages have a longer or different title than the menu label ("Scan" → "Scan stock", "Issue stock" → "Issue stock to an employee", "Monthly email" → "Monthly email template");
- two labels hide what the page is for ("Homepage results", "Who holds what");
- one page subtitle is stale ("Email").

### Cited Findings

**Deals group**

| Menu label → route | Page title / subtitle | What the page shows, and who uses it | Fit |
|---|---|---|---|
| Leads & pipeline → `/admin/pipeline` | "Leads & pipeline" / "Every open deal, grouped by stage." (`src/app/admin/pipeline/page.tsx:60-62`) | Tiles: Deals on record, Awaiting approval, Before survey, Billing; then a stage-banded table of deals (same file, ~lines 76–125). It counts `active_billing` deals (`pipeline/page.tsx` ~line 56). Users: sales and operations (`showPipeline`). | Fits. Caveat: the subtitle says "open" deals while the page includes billing (won) deals; "Deals" alone would match the tile "Deals on record". |
| Website enquiries → `/admin/marketing-enquiries` | "Website enquiries" / "Requests from the public homepage's assessment form." (`src/app/admin/marketing-enquiries/page.tsx:57-59`) | A list of enquiries ("Enquiries" card, line 75). Users: sales. | Fits. Route and old name are "marketing" (`OLD_NAMES`); the label was renamed 2026-11-19 (PROJECT_CONTEXT "The back-office menu reorganised"). |
| Testimonials → `/admin/homepage/testimonials` | "Testimonials" / "What customers say, for the public homepage. Societies write them in their portal; publish the ones to show, hold or reject the rest." (`src/app/admin/homepage/testimonials/page.tsx:45-47`) | A review queue: publish, hold or reject testimonials. | Fits. It is a content moderation job for the public website, not a deal job (see the grouping question below). |
| Homepage results → `/admin/homepage/societies` | "Homepage results" / "The homepage shows the top N societies by savings — pinned ones first … Hold one to keep it off." (`src/app/admin/homepage/societies/page.tsx:22-24`) | A ranked table with columns Place, Society, Savings, Saved to date, Months, On the homepage, Setting (same file, ~lines 41–48); pin and hold controls. Ranking comes from released months (PROJECT_CONTEXT "Homepage testimonials and results from the back office", 2026-11-25). | Vague. "Results" is the homepage section's heading ("Real Buildings. Measurable Results.", PROJECT_CONTEXT 2026-11-25), not the job. The job is choosing which societies are featured on the homepage. The route segment is "societies", and the jump keywords include "homepage results societies impact savings website" (`app-shell.tsx` OLD_NAMES). |
| Field work → `/admin/field` | "Field work" / "The surveys, replacements and installations assigned to you." or "Every deal's field work, across the team." (`src/app/admin/field/page.tsx:38-44`) | Tiles: Assigned to you / Deals in the field, Surveys to run, Replacements, No visit booked (lines 56–80). A non-operations viewer sees only their own jobs (`mineOnly`, line 28). Gated by `showField` (`app-shell.tsx:172`). The comment says "The field team's own list — they do not get the deal (2026-08-24)". | The label fits the content. The grouping is the problem: field accounts are kept off the deal pages (PROJECT_CONTEXT 2026-08-25 "a field account is redirected away from the deal"). |

**Inventory group**

| Menu label → route | Page title / subtitle | What the page shows | Fit |
|---|---|---|---|
| Stock → `/admin/inventory` (also matches `/where`, `/batches`, `/units`) | "Stock" / "Every device from purchase to where it is now. Scan or type a printed code to open it." (`src/app/admin/inventory/page.tsx:101-103`) | Code search; cards "What is where", "Warranty ending soon", "Batches" (lines 165, 195, 219). | Fits as the overview. "Stock overview" would separate it from the other "… stock" items. |
| Procurement planning → `/admin/inventory/planning` (also matches `/purchase-requirements`) | "Procurement planning" / "What each signed deal still needs, against what is in stock …" (`src/app/admin/inventory/planning/page.tsx:34-36`) | Per-society requirements against free stock. The Purchase requirements page ("Purchase requirements", `inventory/purchase-requirements/page.tsx:21-24`) has no menu item of its own and lights this one. | Fits. "Purchase requirements" can only be reached from this menu item, so jump-to will not find it by name (it is not in `jumpPages`). |
| Receive stock → `/admin/inventory/receive` | "Receive stock" / "Record a delivery against the supplier's invoice …" (`inventory/receive/page.tsx:69-72`) | Cards: The invoice, Where and when it arrived, What arrived (`receive-form.tsx:326,404,425`). | Fits. |
| Issue stock → `/admin/inventory/issue` | "Issue stock to an employee" (`inventory/issue/page.tsx:40-42`) | An issue slip to an employee's custody. | Fits. The page title adds "to an employee"; the label is a fair short form. |
| Who holds what → `/admin/inventory/custody` | "Who holds what" / "Stock issued to employees and not yet installed or returned. Overdue means past its expected installation date." (`inventory/custody/page.tsx:59-61`) | Open issue slips per employee, with overdue status. | Mismatched scope. "Who holds what" reads as all stock locations, but that is the Stock page's "What is where" card. This page is only stock held by employees. Better: "Issued stock" or "Stock with employees". The route is "custody". |
| Scan → `/admin/inventory/scan` | "Scan stock" / "Point the camera at a label …" (`inventory/scan/page.tsx:19`) | Camera scanner: open a unit, or collect units for a move (PROJECT_CONTEXT "Phone scanning for stock", 2026-09-25). | Vague alone, and the label differs from the title. In jump-to it shows as "Scan · Inventory", but the bare word collides with other scanning (the field app's Stock tab). The Stock page's own subtitle already offers scan or type. Better: "Scan stock" (the page's own title). |

**Settings** (`/admin/settings`, title "Settings" / "Team, business details and connected services.", `src/app/admin/settings/page.tsx:32`). Each section label below is from `src/lib/settings-sections.ts`.

| Section label → route | Page title | Fit |
|---|---|---|
| Admin users → `/admin/users` | "Admin users" / "Internal ops/support/management accounts." (`src/app/admin/users/page.tsx:30-32`) | Fits. "Back-office accounts" in the description is the clearer phrase. |
| Member positions → `/admin/settings/positions` | "Member positions" (`settings/positions/page.tsx:21`) | Fits. It is about *society* members, but it sits under "Team", which otherwise means FirsThing staff. "Society member positions" removes the ambiguity, or it could move to Business. |
| Monthly email → `/admin/settings/monthly-email` | "Monthly email template" (`settings/monthly-email/page.tsx:22-25`) | Title differs slightly. "Monthly email template" is clearer, because the page edits a template rather than sending email. |
| Offices, suppliers & items → `/admin/inventory/setup` | "Offices, suppliers & items" (`inventory/setup/page.tsx:24-27`) | Fits. It is an inventory setup page living under Settings; the description says so. |
| Google Calendar → `/admin/settings/google-calendar` | "Google Calendar" (`settings/google-calendar/page.tsx:26-29`) | Fits. |
| Google Gmail → `/admin/settings/google-gmail` | "Google Gmail" / "Reads the dedicated pump-room mailbox only …" (`settings/google-gmail/page.tsx:27-30`) | The name is redundant ("Gmail" alone), and it hides the job. Better: "Pump-room mailbox (Gmail)". |
| Zoho Invoice → `/admin/settings/zoho` | "Zoho Invoice" (`settings/zoho/page.tsx:27-30`) | Fits. |
| Email → `/admin/settings/email` | "Email" / "Sent through AWS SES when an invoice is released, to every portal account holding the billing grant for that society." (`settings/email/page.tsx:28-31`) | Vague label, and a stale subtitle. Email is also sent by Monthly close (`src/app/admin/billing/close/actions.ts`) and resend (`src/app/admin/emails/actions.ts`), not only on release (`src/lib/invoice-email.ts`). Better: "Email sending (AWS SES)". |
| Data corrections → `/admin/settings/corrections` | "Data corrections" / "Temporary, operations-only switches for one-time cleanup work." (`settings/corrections/page.tsx:33-36`) | The label collides with the Approvals item "Corrections" (`/admin/approvals`, `app-shell.tsx` ~128), which is a different job: approving correction requests. Better: "Cleanup switches". |

### Inferences
- The team's own words are mostly already on the pages. Copying the page title into the menu would fix "Scan" and "Monthly email" for free.
- "Homepage results" and "Who holds what" describe a view rather than a job, and each overlaps with a neighbour ("Testimonials" / the Stock page's "What is where").

### Gaps
- There is no usage or page-view data in the code to judge which words the team actually uses. Judgments rest on page copy and PROJECT_CONTEXT history.

## Which labels are vague or mismatched, and which duplicate or overlap?

### Takeaway
Six problem labels:
- Homepage results;
- Who holds what;
- Scan;
- Email;
- Google Gmail;
- Data corrections (a name clash with Approvals → Corrections).

### Cited Findings
- "Data corrections" (Settings) vs "Corrections" (Approvals): two different jobs that share one word. `settings-sections.ts` (data section); `app-shell.tsx` ~128; settings page subtitle at `settings/corrections/page.tsx:35-36`.
- "Who holds what" vs the Stock page card "What is where" (`inventory/page.tsx:165`): both answer "where is the stock"; custody is the employee subset only (`inventory/custody/page.tsx:60-61`).
- "Stock", "Receive stock", "Issue stock" and "Scan" (title "Scan stock") repeat "stock". The overview is the only plain "Stock" (`app-shell.tsx` ~187–192).
- There are two email-related labels in different places: Billing → "Sent emails" (`app-shell.tsx`, Billing group) and Settings → "Email" (`settings-sections.ts`). "Email" alone does not say it is the sending setup.
- The water tank API settings page ("Water tank API", `src/app/admin/water-tanks/settings/page.tsx:42`) is an integration, but it is not on the Settings page. It is reached only from a button on Water tanks (`water-tanks/page.tsx:60`), unlike Zoho/Gmail/Calendar, which are under Settings → Integrations.
- Pages whose title differs from the menu label:
  - Scan → "Scan stock";
  - Issue stock → "Issue stock to an employee";
  - Monthly email → "Monthly email template".

  All the others match.
- "Purchase requirements" has its own page and title but no menu item and no jump-to entry. Only the Procurement planning item lights for it (`app-shell.tsx` ~188 `alsoMatches`).

### Inferences
- Renaming "Data corrections" (for example to "Cleanup switches") removes the only true name collision.
- The Water tank API could join Settings → Integrations for consistency; it is gated by operations like the others.

### Gaps
- Whether "Purchase requirements" should be findable by name in jump-to was not investigated beyond `jumpPages` construction (`app-shell.tsx` ~215–224).

## Are any items in the wrong group for their job?

### Takeaway
Three items are in the wrong group, and each is a stronger finding than any label wording:
- Field work belongs to the field team's work, not to Deals.
- Testimonials and Homepage results are website content, not deals.

### Cited Findings
- Field work is gated by `showField` while every other Deals item is `showPipeline` (`app-shell.tsx:166-172`). So a field-only account sees a "Deals" group containing only "Field work", though field accounts are deliberately kept off deals (comment at `app-shell.tsx` ~171; PROJECT_CONTEXT 2026-08-25 "a field account is redirected away from the deal"). The page lists surveys, replacements and installations (`field/page.tsx:42-44`), which are also the subject of Service (inspections) and Schedule/Tasks.
- Testimonials and Homepage results manage the public homepage (`homepage/testimonials/page.tsx:46-47`; `homepage/societies/page.tsx:23-24`), and live under the route `/admin/homepage/*`. Societies → "Public pages" (`app-shell.tsx`, Societies group) is the same kind of job: public website content.
- "Offices, suppliers & items" (`/admin/inventory/setup`) sits under Settings while its route is inventory. It is intentionally a settings page (`SETTINGS_ROUTES` in `settings-sections.ts`), and the description explains it. Acceptable.
- Member positions is under Settings → "Team", but it configures *society* member roles (`settings/positions/page.tsx:21`), not FirsThing staff.

### Inferences
Possible regrouping:
- **Website group** (or "Public site"), holding Website enquiries (arguably), Testimonials, Featured societies (renamed from Homepage results), and Public pages.
- **Field work** moves to top level beside Tasks/Schedule, or into Service. A field-only user then no longer sees a one-item "Deals" group.
- **Member positions** moves to Business, or is renamed "Society member positions".

### Gaps
- Who in the team holds `showField` without `showPipeline` (and so sees the odd one-item Deals group) is not knowable from code. It depends on production account permissions.
