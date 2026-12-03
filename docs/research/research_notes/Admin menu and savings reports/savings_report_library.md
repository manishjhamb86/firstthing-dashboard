# Savings report library: list UX for monthly M&V reports by site and circuit

Scope: patterns for one back-office "Savings reports" tab that lists monthly savings reports by society (site) and metered circuit (and pump room). Each report is one A4 page, versioned, goes draft → published to the society portal, can be withdrawn, and can be emailed with the invoice at monthly close. Research done 2026-12-03 with about 15 tool calls. Some vendor pages could only be read as search snippets; where that is so, it is said.

## 1. Report-library patterns in M&V / energy tools and general SaaS document libraries

### Takeaway
Energy tools split reports into a **template or library** layer (what can be generated) and a **"my reports" or generated-output** layer (what exists). Invoice and document libraries (Stripe, DocuSign) use a **flat list with status tabs or chips, an editable column set, export, a row overflow menu (download PDF and similar), and click-through to a details page**. M&V guidance says what a report must let a reviewer trace (baseline, reporting period, adjustments). That traceability is metadata the list can show.

### Cited Findings
**M&V reporting guidance (what a report is)**
- IPMVP defines savings as baseline-period energy minus reporting-period energy, plus or minus adjustments. Its report requirement is that a QA reviewer can trace how data and analysis followed the M&V plan — [IPMVP Generally Accepted Principles, EVO 2018](https://evo-world.org/images/corporate_documents/IPMVP-Generally-Accepted-Principles_Final_26OCT2018.pdf) (snippet-level read).
- The IPMVP draft defines the reporting period as a defined span of time after implementation used to verify savings — [EVO IPMVP Core Concepts review copy](https://evo-world.org/br/general/1897-x-ipmvp-core-concepts-statutory-review-copy-1/file).
- FEMP M&V Guidelines 5.0 (2024) update the program outlines for the M&V plan, the post-installation report and the **annual** report. Annual M&V reports are required in the performance period for DOE ESPC IDIQ projects — [FEMP M&V Guidelines 5.0](https://www.energy.gov/sites/default/files/2024-10/mv_guide_5_0.pdf); [FEMP 4.0 supplement](https://www.energy.gov/sites/default/files/2023-09/supplement-to-mv-guidelines_version-4.pdf).
- BPA's protocols split reporting into "General Verification Report Requirements Based on IPMVP" and "Additional Savings Verification Report Requirements" — [BPA End-Use Metering Protocol](https://www.bpa.gov/-/media/Aep/energy-efficiency/measurement-verification/4-bpa-mv-end-use-metering-protocol.pdf).
- LBNL guidance for meter-based (Option C / M&V 2.0) claims asks for the baseline and reporting periods to be documented, any blackout period noted, and reporting-period plots and CUSUM charts included — [LBNL M&V 2.0 guidance 2019](https://buildings.lbl.gov/sites/default/files/LBNL%20Guidance%20on%20M%26V%202.0%20savings%20claims%202019-06-30.pdf).
- SEAI: an M&V report need not be written by a CMVP but must be impartial — [SEAI M&V Report Guidance](https://seai.ie/publications/SEAI-MV-Report-Guidance.pdf).

**Energy management tools**
- ENERGY STAR Portfolio Manager has a Reporting tab with standard templates (8 preselected-metric templates in one guide) plus custom templates. Generated reports and templates are listed together under "My Reports and Templates", where you can generate a spreadsheet, share a template, or request data — [Portfolio Manager 301, May 2023](https://www.energystar.gov/sites/default/files/asset/document/Portfolio%20Manager%20301%20-%20May%202023_508.pdf); [Custom Reporting API guide](https://portfoliomanager.energystar.gov/webservices/home/api/reporting/customReports).
- EnergyCAP's report area has folders: Recent Reports, Reports Library (by user role), My Reports, Reports Shared with Me. A report must be saved before it can be subscribed to. A subscription emails the report daily, weekly, monthly or quarterly using its saved filters. A "distribution" goes to a user group, a subscription to its creator — [EnergyCAP Reports overview](https://helpcenter.energycap.com/um/reports/reports_overview); [EnergyCAP 7.10 release notes](https://helpcenter.energycap.com/um/release_notes/7.10); [Catalyst 2025 deck](https://conferences.energycap.com/hubfs/Conferences/Catalyst%202025%20-%20Atlanta/Catalyst%20Atlanta%202025%20Presentations/6.%20From%20Data%20to%20Decisions%20Maximizing%20the%20Value%20of%20Dashboards%20and%20Reports%20-%20Josh.pdf?hsLang=en) (snippet-level).
- Measurabl surfaces data gaps per portfolio, site and meter. A "Meter Completeness" column shows gaps and overlaps. The Data Completeness page filters building cards by Floor Area Coverage, Meter Completeness, Property Manager, Type, Location, Size, and by performance period. "View all issues" opens a list view, and a "Missing Bill" gap prompts a PDF upload — [Measurabl Data Integrity Monitoring Tools](https://support.measurabl.com/hc/en-us/articles/360039409192-Measurabl-s-Data-Integrity-Monitoring-Tools); [Data Completeness spotlight](https://www.measurabl.com/resources/product-spotlight-data-completeness/) (snippet-level).

**General SaaS document and invoice libraries**
- Stripe Invoices page: filter by **tabs or chips**; **Edit columns** to choose what shows; **Export** all or a subset as CSV; row **overflow menu (⋯)** with Download PDF (a receipt if paid, else the invoice), duplicate, delete draft, view customer. Clicking a row opens a details page whose actions depend on status — [Stripe: Manage invoices](https://docs.stripe.com/invoicing/dashboard/manage-invoices).
- Stripe has 5 lifecycle statuses (draft, open, paid, uncollectible, void; void is terminal). **Badges such as "Past due", "Retrying" and "Pending" are display overlays on an open invoice, not statuses**, and some badges have explanatory tooltips. The list can show "Pending" while the details page shows "Open" — [Stripe: Manage invoices](https://docs.stripe.com/invoicing/dashboard/manage-invoices); [Stripe invoice states](https://support.stripe.com/questions/invoice-states?locale=en-GB).
- DocuSign's Manage page lists envelopes with status, search, folders and quick views (e.g. "Action Required", "Completed"), plus per-envelope actions such as resend and correct. API status values include Created, Sent, Delivered, Signed, Completed, Declined, Voided — [SFSU DocuSign guide](https://docusign.sfsu.edu/track-document); [UT Austin wiki](https://cloud.wikis.utexas.edu/wiki/spaces/ugshelp/pages/54727416); [Microsoft DocuSign connector](https://learn.microsoft.com/connectors/docusign) (secondary sources, not DocuSign's own help).

### Inferences
- FirsThing reports map onto Stripe's model closely. A small set of true lifecycle states (not generated / draft / published / withdrawn) can carry overlay badges ("changed since published", "emailed", "awaiting readings") rather than being multiplied into more states.
- A "quick view" named for the user's job, like DocuSign's "Action Required", fits monthly close: "Needs attention this month" = not generated, draft, or changed since published.
- Report metadata worth a column or a detail line comes straight from IPMVP traceability: the period, the basis (benchmark vs theoretical), the baseline in force, days counted versus excluded, and the version.
- The EnergyCAP subscription concept already exists in FirsThing as the monthly close email. The library could show "emailed on" as audit, not a new scheduling feature.

### Gaps
- Schneider Resource Advisor, QuickBooks, Xero, Zoho and Atlassian DynamicTable docs were not fetched (call budget). No primary source on their report-list columns.
- No vendor found with a library listing *per-site, per-meter monthly M&V reports*. ESCO and M&V tools appear to deliver reports as documents, not as a browsable per-month library. This is an absence of evidence, not confirmed.

## 2. Matrix (sites × months) vs flat list vs grouped list; status chips; bulk actions

### Takeaway
NN/g's four table tasks (find, compare, act on one, act in bulk) favour a **flat, filterable, sortable list with a human-readable first column and batch actions** as the default. A grouped list (by society, rows per circuit) fits "find one site's reports". A **sites × months matrix** works as a **coverage or completeness view** (Measurabl's data-completeness pattern), not as the main action surface. Status indicators should pair colour with text and an icon or shape, show the highest-attention state when grouped, and stay few (5–6 at most).

### Cited Findings
- NN/g (Apr 2022) names four core table tasks: find records that fit criteria, compare data, view/edit/add a single row, take action on records — [NN/g Data Tables: Four Major User Tasks](https://www.nngroup.com/articles/data-tables/).
- Find: the first column should be a human-readable identifier, not an ID. Order default columns by importance and keep related columns together. Filters should be discoverable and fast, with a clear visual sign that filters are active — [NN/g](https://www.nngroup.com/articles/data-tables/).
- Compare: freeze header rows and columns when the table exceeds the screen; use zebra striping or hover highlighting; make hiding and reordering columns cheap and visible — [NN/g](https://www.nngroup.com/articles/data-tables/).
- Single row: avoid modals for deep editing because they hide neighbouring records; prefer a non-modal side panel or a separate page — [NN/g](https://www.nngroup.com/articles/data-tables/).
- Act: inline row actions work for only one or two actions. Use row checkboxes with action buttons above or below the table, and add Select All when applying one action to the whole set is common — [NN/g](https://www.nngroup.com/articles/data-tables/).
- Polaris IndexTable: index tables should include bulk actions. Bulk action labels use verb + noun ("Delete customers"). The condensed (≤490px) variant removes multi-select, so use it only when bulk isn't essential. Define the scope of "select all" (loaded page vs all matching the query). Newer web components put the primary bulk action as a button and the rest in "More actions" — [Polaris Index table](https://polaris.shopify.com/components/index-table); [Shopify: select-all actions migration](https://shopify.dev/docs/apps/build/app-home/migrate-from-polaris-react/select-all-actions); [Shopify: bulk actions migration](https://shopify.dev/docs/apps/build/app-home/migrate-from-polaris-react/unstable-bulk-actions) (snippet-level).
- Carbon DataTable: a batch action bar appears at the top once a row is selected. While batch mode is active, single-row action icons and overflow menus are disabled; exit by cancel or deselect-all. The toolbar holds global actions (settings, complex filters, export), at most 5, with the rest in overflow. The header checkbox has an indeterminate state. Expandable rows hold supplementary or slow-loading data; if it feels cramped, use a page or side panel instead — [Carbon Data table usage](https://carbondesignsystem.com/components/data-table/usage/).
- Carbon: row heights 24/32/40 (default)/48/64 px; pagination at the bottom; skeletons instead of spinners for slow loads — [Carbon Data table usage](https://carbondesignsystem.com/components/data-table/usage/).
- Carbon accessibility discussion: batch and general toolbars as `role="toolbar"` with distinct labels ("Batch actions"), and hide the batch bar from assistive tech when it is visually hidden — [carbon issue #5242](https://github.com/carbon-design-system/carbon/issues/5242).
- Carbon status pattern: pair at least two of colour, shape and symbol, plus a text label; never colour alone; 3:1 contrast against the background. Shape indicators suit dense tables and lifecycle phase. Use plain text when no action is needed. Too many indicators (5–6+) overwhelm. Severity runs high (act now) / medium / low ("ready to view, has changed"). **When consolidating statuses, show the highest-attention one** — [Carbon status indicator pattern](https://carbondesignsystem.com/patterns/status-indicator-pattern/).
- NN/g separates validation, notifications and status indicators. Passive, low-urgency status suits badges and small non-modal cues — [NN/g Indicators, Validations, Notifications](https://nngroup.com/articles/indicators-validations-notifications) (snippet-level).
- Measurabl's completeness view is the nearest found example of a "where are the gaps" view across sites and periods: per-site and per-meter completeness, filterable, drilling to an issue list — [Measurabl Data Integrity Monitoring Tools](https://support.measurabl.com/hc/en-us/articles/360039409192-Measurabl-s-Data-Integrity-Monitoring-Tools).

### Inferences
- **Default view: a grouped list for the selected month.** Month selector at top, defaulting to the month just closed (as FirsThing's Monthly close already does). Rows grouped by society, one row per circuit or pump room. Columns: Circuit (human-readable, first), Status chip, Saving % / kWh saved, Basis, Version, Published on / by, Emailed on, row actions.
- **Secondary view: a society × month matrix** (cells = status shape plus a short label) for coverage over the last 6–12 months. One cell per society showing the worst circuit status (Carbon's highest-attention rule), expanding to its circuits. Read-only, clicking through to the report. It answers "which societies missed a report", which the flat list answers badly.
- **Flat list mode** (all months, sortable, filterable by status, society, period, basis) for audit and search, for example "everything withdrawn this year".
- **Statuses** (keep ≤5 lifecycle states plus overlays):
  - lifecycle — Not generated (readings exist, no report) · Draft · Published · Withdrawn;
  - overlay badges — "Changed since published" (current figures ≠ the published snapshot) and "Emailed".
  - Stripe's model of lifecycle status plus display badge avoids state explosion.
- **Bulk actions** (verb + noun, batch bar on selection): "Publish reports", "Download PDFs" (zip), "Email reports" (likely to run through Monthly close rather than here, to avoid two send paths). Select-all scope = the current filtered month. Withdrawal is destructive and needs a reason, so keep it single-row.
- **Row click** opens the existing per-circuit report page (NN/g: a page or non-modal panel, not a modal).

### Gaps
- No empirical study found comparing matrix vs grouped list for periodic-report coverage. The recommendation is design inference from completeness tools and the NN/g task model.
- No NN/g article specifically on filter UX for date periods was fetched.

## 3. Versioning display, "published vs current differs", and audit info

### Takeaway
Show the **published version as the record**, flag divergence as a passive badge on the row with an explanation on hover or in the detail, and keep version history and audit (who generated, published, withdrew, emailed, and when, with reason) on the detail page rather than in the list. Stripe's "list badge differs from detail status" precedent and its "void and reissue, never edit finalised" rule support immutable published snapshots.

### Cited Findings
- Stripe: after finalisation the due date can't change; you void and issue a new invoice. Void is terminal — [Stripe Manage invoices](https://docs.stripe.com/invoicing/dashboard/manage-invoices); [Stripe invoice states](https://support.stripe.com/questions/invoice-states?locale=en-GB).
- Stripe: a badge can carry an explanatory tooltip on hover, and the list badge can differ from the details-page status (Pending vs Open) — [Stripe Manage invoices](https://docs.stripe.com/invoicing/dashboard/manage-invoices).
- Carbon: "has changed" / "ready to view" is a **low-severity** status — passive feedback, not an alarm — [Carbon status indicator pattern](https://carbondesignsystem.com/patterns/status-indicator-pattern/).
- IPMVP: the report must let a reviewer trace data and analysis back to the M&V plan, which argues for keeping each published version reproducible — [IPMVP Generally Accepted Principles](https://evo-world.org/images/corporate_documents/IPMVP-Generally-Accepted-Principles_Final_26OCT2018.pdf).
- Carbon: supplementary information goes in expandable rows or, if cramped, a side panel or page — [Carbon Data table usage](https://carbondesignsystem.com/components/data-table/usage/).

### Inferences
- List: "v3 · published 04-12-2026 by Yogesh" in one cell; a "Changed since v3" badge (amber shape plus text) when the current figures differ, with a tooltip giving the difference (e.g. "saving 61.2% → 62.0%").
- Detail page (the existing circuit report page): version history table (version, generated, published, withdrawn with reason, emailed with recipients), and a "compare with published" action.
- Withdrawn reports stay listed (struck, with reason), matching FirsThing's existing "removed rows stay visible" rule.

### Gaps
- No primary source found on how M&V or ESCO software displays report version diffs specifically.

## 4. Mobile considerations and accessibility

### Takeaway
Data tables are exempt from WCAG 1.4.10 Reflow, so horizontal scroll with a sticky first column or header is acceptable. Stacked cards suit row-oriented data such as one report per row, but weaken table semantics and comparison. Keep real `<table>`/`<th scope>` markup, put mobile labels in the DOM rather than CSS-only content, and recognise that bulk selection is commonly dropped on small screens.

### Cited Findings
- WCAG 1.4.10 Reflow exempts data tables; scrolling with fixed headers is acceptable — [W3C WAI responsive tables tips](https://w3c.github.io/wai-mobile-intro/mobile/responsive-tables); [Smashing Magazine, Dec 2022, part 1](https://smashingmagazine.com/2022/12/accessible-front-end-patterns-responsive-tables-part1).
- Use `<th>` with `scope="col"` / `scope="row"` (WCAG technique H63). CSS-generated labels may not reach assistive tech, so a DOM label is safer. `display:block` or `flex` on table elements can strip table semantics in some browsers — [ESDC accessibility course, responsive tables](https://bati-itao.github.io/learning/esdc-self-paced-web-accessibility-course/module8/responsive-tables.html); [Adrian Roselli, responsive accessible table](https://adrianroselli.com/2017/11/a-responsive-accessible-table.html).
- Stacking hurts column comparison; offer it as an option or reserve it for row-oriented data — [Smashing Magazine part 2](https://Smashingmagazine.Com/2022/12/accessible-front-end-patterns-responsive-tables-part2/); [Lullabot](https://www.lullabot.com/articles/responsive-html-tables-presenting-data-accessible-way).
- Polaris condensed tables (≤490px) remove multi-select — [Polaris Index table](https://polaris.shopify.com/components/index-table).
- Carbon: on touch devices, row overflow menus always show (no hover); each action has its own click target; header select-all has an indeterminate state — [Carbon Data table usage](https://carbondesignsystem.com/components/data-table/usage/).
- Status: never colour alone; 3:1 contrast — [Carbon status pattern](https://carbondesignsystem.com/patterns/status-indicator-pattern/).
- Microsoft style: limit columns on small screens and keep cell text to one line — [Microsoft Style Guide: tables](https://learn.microsoft.com/en-us/style-guide/scannable-content/tables).

### Inferences
- On a phone the grouped list becomes stacked cards: society heading, one card per circuit with status chip, saving %, and the version and published line. Bulk actions are hidden (bulk publish and email are desk tasks). The matrix view is desktop-only, or uses horizontal scroll with a sticky society column.
- Status chips need text plus an icon or shape; the month selector and filters must announce the active filter state (NN/g "clear indication when filters are active").

### Gaps
- No source specific to accessibility of status matrices (heatmap-style grids). Standard table semantics with text in every cell is the inferred approach.
