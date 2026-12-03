# Menu names audit — Lighting, Water and Billing groups

Scope: the 12 menu items in the Lighting, Water and Billing groups of `src/components/app-shell.tsx` (lines ~151–184). Every claim cites a repo file (path relative to repo root, line numbers where useful). This is a code audit; nothing was changed.

Menu definitions:
- Lighting group: `src/components/app-shell.tsx:151-158` (comment: "Two tabs, not one: a circuit chasing a benchmark and a society holding one are different questions (2026-08-21). Live first: checked daily.")
- Billing group: `src/components/app-shell.tsx:175-184`
- Water group: `src/components/app-shell.tsx:185-188`
- Jump-to old-name keywords (`OLD_NAMES`): `src/components/app-shell.tsx:~196-216`. Only `/admin/billing/close` ("billing board") from these 12 has a keyword; the others have none.

## Does each label describe the page's main job, and does it match the page title?

### Takeaway
Nine of twelve labels match their page title exactly and describe the page acceptably. The real problems: **"Deviations"** is jargon, and its queue is fed only by a billing run that is not in the live path, so the page is effectively always empty. **"Monthly uploads"** names the action, not the subject (meter readings). **"Live monitoring" / "Demo monitoring"** are a vague pair that depends on knowing the internal word "demo". **"Monthly close"** differs from its page title ("<Month> close"), which is fine. **"Meters"** omits that it is eWeLink-mirrored energy meters only.

### Cited findings (per item)

**1. Live monitoring — `/admin/live-monitoring`**
- Page title "Live monitoring", subtitle "Installed, signed off and billing." — `src/app/admin/live-monitoring/page.tsx:82-84`.
- What it shows: every circuit matching `LIVE_MONITORING_WHERE`, grouped by society. Each circuit shows its benchmark %, the measured savings % over monitoring days since billing start, day count and last reading. A chip counts circuits below band. — `src/app/admin/live-monitoring/page.tsx:15-81`.
- Purpose, per the code comment: "the circuits past commissioning AND past installation, whose monthly readings feed billing… an ongoing per-society question — are we holding the benchmark we bill on" — `src/app/admin/live-monitoring/page.tsx:1-8` (top comment).
- Who: `manage_survey` or `manage_pipeline` holders (ops / field) — `src/app/admin/live-monitoring/page.tsx:10-13`.
- Fit: partial. "Live" is ambiguous: it could mean real-time telemetry, but the page shows period savings vs benchmark. Its real job is "are billing circuits holding their benchmark".
- Better label: **"Savings vs benchmark"** or **"Billing circuits"**. The subtitle already says "billing".

**2. Demo monitoring — `/admin/demo-monitoring`**
- Page title "Demo monitoring", subtitle "Circuits still establishing a benchmark, most urgent first." — `src/app/admin/demo-monitoring/page.tsx:152-154`.
- What it shows: every demo still being walked, grouped by which side of the light replacement it is on, with the one step each is waiting for. It also holds the FEAT-015 investigation queue (open demo-result reviews, repeat failures ranked first) — `src/app/admin/demo-monitoring/page.tsx:30-51,75-85`. A live circuit "belongs to the other tab entirely" — line 50.
- Who: same `showMonitoring` gate as Live — `src/components/app-shell.tsx:153`.
- Fit: reasonable for the team, which uses "demo" daily (PROJECT_CONTEXT.md, demo sections). But the label hides two things: that the page is a work queue (next step per demo, plus out-of-band reviews), and that its output is the benchmark.
- Better label: **"Demos in progress"**, or **"Benchmark demos"**. The pair would then read "Demos in progress" / "Savings vs benchmark", each saying its stage.
- Naming history: `/admin/monitoring` was the original name and now redirects, per the PROJECT_CONTEXT.md 2026-09-20 review ("`/admin/monitoring`… legacy redirects doing their job").

**3. Meters — `/admin/meters`**
- Page title "Meters", subtitle "SONOFF meters mirrored from the eWeLink account, and the circuit each one measures." — `src/app/admin/meters/page.tsx:81-83`.
- Shows: a connection/authorisation empty state (lines ~97), a "Needs attention" card (112) and a "Fleet health" card (155), then the meter list with assign, unassign and owner. Matches the 2026-08-28 meter module in PROJECT_CONTEXT.md.
- Fit: good. It is the energy-meter device fleet. It sits only under Lighting, while pump-room EMS meters are separate (`src/app/admin/pump-rooms/page.tsx:63`). So "Meters" could mislead someone looking for a pump-room meter.
- Better label (optional): **"Energy meters"**. Low priority.

**4. Monthly uploads — `/admin/readings`**
- Page title "Monthly uploads", with a computed subtitle "`{period}` · X of Y billable circuits have readings" — `src/app/admin/readings/page.tsx:70-72`. The route is `/readings`, not `/uploads`, so the label and the route differ.
- Shows: a period selector (an explicit choice, "never read from the file's own dates", line ~121), the upload form (ops lead only; others see "Uploading readings… you can see every upload", lines 140-146), "Awaiting readings" (billable circuits with no committed file this period, lines 150-155), and "Uploads this period" (line 190).
- Scope note: one file per circuit per period, with FEAT-043-AC-5 duplicate handling — top comment `src/app/admin/readings/page.tsx:1-5`.
- History: renamed from "Readings" to "Monthly uploads" because beside "Meters" the old name "read as a synonym for it" — PROJECT_CONTEXT.md:6693.
- Context: since 2026-09-26 the meter store projects monitoring days automatically, and the monthly upload only fills days no meter covers — PROJECT_CONTEXT.md:8143. So this page is now a fallback / gap-fill for circuits without a bound meter, not the main path.
- Fit: weak. "Uploads" says nothing about meter readings, and "monthly" is right. The page's main signal is which billable circuits lack readings this month.
- Better label: **"Monthly readings"** (keeps the "not Meters" distinction and names the data). Or **"Reading uploads"**. Add "readings" as a jump-to keyword at minimum.

**5. Device catalog — `/admin/device-catalog`**
- Page title "Device catalog", subtitle "What the survey and installer dropdowns offer." — `src/app/admin/device-catalog/page.tsx:52-54`.
- Purpose: the CON-45 catalog of original fixtures found on surveys and replacement fittings installed, plus the 1–5 compatibility mapping — top comment `src/app/admin/device-catalog/page.tsx` (first lines). A chip flags unmapped originals (line 55-56).
- Group: moved from Settings into Lighting (2026-10-17, user-caught) — `src/components/app-shell.tsx:156`.
- Fit: OK, but "Device" is generic: the page holds light fittings. Inventory also has item types (`src/components/app-shell.tsx:190-196`), so "device" could be confused with stock items.
- Better label (optional): **"Light fittings catalog"** / **"Fixture catalog"**. It is reference data rather than daily work, so it arguably belongs at the end of the group (it already is).

**6. Water tanks — `/admin/water-tanks`**
- Page title "Water tanks", subtitle "Every tank sensor in the Smart Life account — assign each one to the society it serves." — `src/app/admin/water-tanks/page.tsx:47-58`.
- Shows the mirrored Tuya devices, with not-configured / empty states (line 84). Non-tank devices sit behind an "Other devices" chip (PROJECT_CONTEXT.md 2026-09-15 entry).
- Fit: good.

**7. Pump rooms — `/admin/pump-rooms`**
- Page title "Pump rooms", subtitle "Daily EMS pump-room meter emails, read automatically — classify each subject once, then it's read forever." — `src/app/admin/pump-rooms/page.tsx:54-63`.
- Shows a "waiting to be classified" chip (57-58), a "Needs classification" card (93), and a table of Society / Type / Last reading / kWh per day (pump-rooms page ~lines 120-127). Each room's page holds the before-FirsThing baseline and savings (PROJECT_CONTEXT.md 2026-11-13 entry).
- Fit: good. It sits under Water although it measures electricity, which is right by job (pump-room automation is a water service line).

**8. Monthly close — `/admin/billing/close`**
- Page title is dynamic, "`{Month YYYY}` close"; subtitle "For each society: publish the savings report, release the bill, then email both." — `src/app/admin/billing/close/page.tsx:30-32`.
- Shows each billing society's state (report / bill / email) — PROJECT_CONTEXT.md, 2026-11-18 monthly close desk entry. It replaced the old Billing board: `/admin/billing` redirects there and keeps the jump-to keyword "billing board" (`src/components/app-shell.tsx` OLD_NAMES; PROJECT_CONTEXT.md 2026-11-19 entry).
- Fit: good. "Month-end close" is standard accounting vocabulary. The title differs from the label only by naming the month, which is fine.

**9. Invoice intake — `/admin/billing/intake`**
- Page title "Invoice intake"; subtitle shows the Zoho connection state — `src/app/admin/billing/intake/page.tsx:220-224`.
- Job: Zoho invoices (fetched or uploaded PDFs) are read, reviewed, submitted as a month of record, filed as a document, or recorded as a retail sale (PROJECT_CONTEXT.md, MS-09 and 2026-11-27 intake-redesign entries).
- Fit: acceptable, but "intake" is internal process jargon. The accounts team would say "Zoho invoices" or "Upload invoices". The page also routes retail sales and document filing, so its job is wider than "intake".
- Better label (optional): **"Zoho invoices"** or **"Invoices to process"**.

**10. Sent emails — `/admin/emails`**
- Page title "Sent emails", subtitle "Every email sent from the app — what went, to whom, and when. Open one to read it or send it again." — `src/app/admin/emails/page.tsx:42`.
- Email kinds: "Monthly report & invoice", "Test — monthly email", "Invoice ready", "Test — settings", "Other" — `src/lib/email-log.ts:2-8`.
- Fit: label and title match exactly and describe the page.
- Grouping: the subtitle says "every email sent from the app", which is app-wide. Today every real kind is billing-related (monthly close, invoice ready), so the Billing group is defensible. If other kinds are added (meter alerts, visits), it belongs in Settings or a top-level item. The settings-test kind is already non-billing.

**11. Deviations — `/admin/billing/deviations`**
- Page title "Deviations", subtitle "Out-of-band circuit-months, most urgent first." — `src/app/admin/billing/deviations/page.tsx:58-61`. Its back link goes to Monthly close (line 59).
- Stats: Open reviews, "A coverage gap may explain", "Exposing next month", Decided. Empty state: "Every circuit-month calculated so far measured inside its contracted band. A review is raised automatically when one does not." — `src/app/admin/billing/deviations/page.tsx:74-106`.
- **Key finding**: the only code that creates a `DeviationReview` is `runCalculation` in `src/app/admin/billing/actions.ts:536`. That readings-based run is CON-47 "phase two" and not in the live monthly path; "runCalculation… isn't called anywhere in the live monthly path anymore" — PROJECT_CONTEXT.md, "MS-08 closed (2026-09-22)" entry; its "Run month" button was removed with the billing board (PROJECT_CONTEXT.md 2026-11-19). So in practice this queue is always empty, and its "caught up" message is misleading. The live substitutes are the band alerts (notifications) and the release queue's basis-regression check (`release-triage.ts`, PROJECT_CONTEXT.md MS-09 entry).
- Fit: poor. "Deviations" is blueprint jargon (CAP-05 deviation review). An accounts user would not know it means "a circuit's savings fell outside the contracted band for a month".
- Better label: **"Below-band months"** or **"Savings reviews"**. Better still, hide the menu item until phase-two billing raises reviews, or route it to the live band-alert list.

**12. Retail customers — `/admin/retail-customers`**
- Page title "Retail customers", subtitle "Customers billed for items sold directly — a society or not. Not a savings month, no portal access." — `src/app/admin/retail-customers/page.tsx:34-36`. It has a New retail customer action (line 37).
- Job: customers (optionally linked to a society) with their retail invoices, billed and unpaid totals and advances (PROJECT_CONTEXT.md 2026-09-25 retail entries).
- Fit: label and title match, and "retail" is how the user described it ("We also sell some items as retail product"). It belongs in Billing (its invoices come through Invoice intake). One could argue for Inventory or a Sales group, but its data is invoices and payments, so Billing is right.

### Inferences
- Exact label = page-title matches: Live monitoring, Demo monitoring, Meters, Monthly uploads, Device catalog, Water tanks, Pump rooms, Invoice intake, Sent emails, Deviations, Retail customers (11). Mismatch: Monthly close only (the title adds the month).
- Route vs label inconsistencies, invisible to users but confusing for links: `/admin/readings` → "Monthly uploads"; `/admin/emails` sits outside `/admin/billing/` while in the Billing group; `/admin/retail-customers` likewise.
- Overlap or conflict:
  - **Live monitoring vs Meters vs Monthly uploads**: all three concern meter readings. Live = savings from readings; Meters = the devices and their hourly store; Monthly uploads = hand-filled readings for meterless days. Without "readings" in any label, a user looking for "readings" has no obvious target, and jump-to has no keyword for it.
  - **Deviations vs Demo monitoring's investigation queue vs the notification "below band" alerts**: three "out of band" surfaces. Demo monitoring = demo out of band (FEAT-015); Deviations = billed month out of band (dormant); band alerts = live circuit below band (notifications / Home card). A user cannot tell which to check.
  - **Bill release** lives under Approvals (`src/components/app-shell.tsx:131`), not Billing, by design (the 2026-11-19 reorganisation put all queues in Approvals). So the billing workflow is split across two groups. That is acceptable, but Monthly close should link to it, which it does through the calculation pages.
- Grouping: Sent emails is the only arguably misplaced item, and only if non-billing email kinds grow. Retail customers is correctly placed. Device catalog under Lighting is correct (lighting fixtures only).
- The Lighting group's own order comment ("Live first: checked daily") supports keeping order. The renames suggested above do not change order.

### Gaps
- No usage or page-view data exists to confirm which wording the ops and accounts teams actually use. PROJECT_CONTEXT.md 2026-11-19 says "Order is by role cadence — there is no page-view data to rank by."
- Whether Deviations should be hidden or repointed is a product decision. The code only shows that nothing live writes to it.
- I did not read every child component (e.g. `meters-list-client.tsx`, `intake-list`) in full. Section names are taken from the page.tsx headers and cards plus PROJECT_CONTEXT.md descriptions.

## Which labels are vague or jargon?

### Takeaway
Most vague / jargon: **Deviations** (jargon, and dormant), **Monthly uploads** (names the action, not the data), and the **Live / Demo monitoring** pair (relies on the internal "demo" vs "live" distinction; "live" suggests real-time). Mild: **Invoice intake** ("intake"), **Device catalog** ("device"), **Meters** (which meters).

### Cited findings
- Deviations = CAP-05 / FEAT-055 blueprint terminology; the page's own empty state needs a sentence to explain it — `src/app/admin/billing/deviations/page.tsx:102-106`.
- "Monthly uploads" was itself a rename to avoid "Readings" being read as a synonym for Meters — PROJECT_CONTEXT.md:6693.
- Live monitoring's purpose ("are we holding the benchmark we bill on") is in a code comment, not the label — `src/app/admin/live-monitoring/page.tsx:1-8`.
- Demo monitoring includes a review queue the label doesn't hint at — `src/app/admin/demo-monitoring/page.tsx:34-38`.

### Inferences
- Suggested set (labels only, same routes and order):
  - Lighting: Savings vs benchmark (was Live monitoring) · Demos in progress (was Demo monitoring) · Energy meters (was Meters) · Monthly readings (was Monthly uploads) · Light fittings catalog (was Device catalog).
  - Water: unchanged.
  - Billing: Monthly close · Zoho invoices or Invoice intake (keep if the accounts team already says "intake") · Sent emails · Below-band months (was Deviations, or hide) · Retail customers.
- Whatever renames ship, add the old labels to `OLD_NAMES` so jump-to habits still work, as was done on 2026-11-19 (`src/components/app-shell.tsx` OLD_NAMES comment).

### Gaps
- No team vocabulary survey is available; the suggestions are inferred from page copy and PROJECT_CONTEXT.md usage.

## Are any items in the wrong group?

### Takeaway
None is clearly wrong today. Sent emails is app-wide by its own subtitle but billing-only in content. Retail customers fits Billing. Pump rooms under Water is correct by service line, though it measures electricity.

### Cited findings
- Sent emails: "Every email sent from the app" — `src/app/admin/emails/page.tsx:42`. The kinds are all billing or tests — `src/lib/email-log.ts:2-8`.
- Retail customers: billed items, invoices, no savings month — `src/app/admin/retail-customers/page.tsx:36`.
- Pump rooms: EMS electricity meter emails — `src/app/admin/pump-rooms/page.tsx:63`.
- Bill release is under Approvals, not Billing — `src/components/app-shell.tsx:131`.

### Inferences
- If Sent emails gains non-billing kinds, move it to Settings (beside the Email settings page) or make it top level.
- Deviations is the item most worth moving out of the menu, because it is dormant, not because it is in the wrong group.

### Gaps
- Unknown whether more email kinds are planned.
