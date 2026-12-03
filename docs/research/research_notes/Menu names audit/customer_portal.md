# Customer portal menu labels — code audit

Scope: the society portal's sidebar, phone tab bar and header links, measured against what each page actually renders. This is a code audit only: every source below is a file path in the repo (`src/app/portal/…`), and no file was changed. The menu is built in `portal-nav-entries.ts` (`portalNavEntries`, lines 59–96). The phone tab bar is built in `portal-shell.tsx` (lines 65–78).

## Does each label say what a society committee member gets there, in their words?

### Takeaway
Most labels describe their page accurately. Five do not: **Savings**, **Pump room**, **Inventory**, **Society admin** and **Support**. Their pages either show something narrower or broader than the word suggests, or use FirsThing's internal terms (for example "EMS report", "Metering"). Three page titles differ from their menu labels: "Your savings", the "Good day, …" home page, and the "<type> pump room" title.

### Cited Findings

**Home** (`/portal`)
- Sources: [portal-shell.tsx:76](src/app/portal/portal-shell.tsx); [page.tsx:231–232](src/app/portal/page.tsx); [page.tsx:580–869](src/app/portal/page.tsx).
- Menu label: "Home". It is the phone tab bar's fixed first slot, and the sidebar's top entry.
- Page title: "Good day, {first}". Subtitle: "You are logged in as … · {authority}".
- Page shows these cards:
  - Live savings trend
  - Your circuits
  - Readings since billing started
  - Billing
  - Latest inspection
  - Water tank status
  - Recent activity
  - Your demo savings report
  - the star-partner showcase (page.tsx:127)
- Verdict: the label fits. The page has no H1 naming it as home, which is normal for dashboards. Its main figure ("Total saved", per PROJECT_CONTEXT 2026-10-02) duplicates the Savings tab.

**Savings** (`/portal/savings`)
- Sources: [portal-nav-entries.ts:62–64](src/app/portal/portal-nav-entries.ts); [savings/page.tsx:22,104](src/app/portal/savings/page.tsx); [savings-view.tsx:7–11,75–78,88–112](src/app/portal/savings/savings-view.tsx).
- Menu label: "Savings". It shows when the member has the electricity OR the water_tanks grant.
- Page title: "Your savings". Subtitle: the society's name and location.
- Page shows:
  - Hour / Day / Month / Overall tabs;
  - a "Total saved" panel combining Electricity ₹ and "Water" ₹;
  - an Electricity card (LED lighting, N lights);
  - a "Water" card, subtitled "Pump room automation".
- What the "Water" card measures: its explanatory note says it is "the pump room's electricity per kilolitre before automation, against each day's" (savings-view.tsx:112). It is **electricity saved by the pump room**, not water saved.
- Verdict: "Savings" fits as a label.
  - The "Water" card label is misleading. A resident will read it as water conserved, but it is electricity (₹) saved in pumping.
  - The menu label "Savings" and the title "Your savings" differ slightly; this is harmless.

**Electricity** (`/portal/electricity`)
- Sources: [electricity/page.tsx:90–110,221,320,331,504,548](src/app/portal/electricity/page.tsx).
- Page title: "Electricity". Subtitle: "Consumption & savings · figures for {month}", with a savings-band chip.
- Page shows these cards:
  - Billed months (₹ and savings % by month, with a year filter)
  - Consumption (chart)
  - Circuit-wise (each circuit's lights, baseline and saving)
  - Your meters / Meters (live meter readings)
  - the light-count history (PROJECT_CONTEXT 2026-09-26)
- Also: a share note ("Your society keeps X% of the verified saving").
- Verdict: the label is accurate but broad. It is really "LED lighting and meters". Its savings content overlaps the Savings tab (both show billed months and daily savings).
- Old routes `/portal/lighting` and `/portal/meters` redirect here ([lighting/page.tsx:6](src/app/portal/lighting/page.tsx); [meters/page.tsx:6](src/app/portal/meters/page.tsx)). This confirms the page is the lighting and meters page.

**Water tanks** (`/portal/tanks`)
- Sources: [tanks/page.tsx:199–206,255–270](src/app/portal/tanks/page.tsx).
- Page title: "Water tanks". Subtitle: "Live levels, grouped by what each setup supplies".
- Page shows live tank levels, grouped Domestic / Flush / STP / Not yet classified, then by tower.
- With no tanks, the page shows `WaterPitch`, a sales pitch and enquiry form for tank monitoring and pump automation.
- Verdict: the label fits.

**Pump room** (`/portal/pump-room`)
- Sources: [portal-nav-entries.ts:71–77](src/app/portal/portal-nav-entries.ts); [pump-room/page.tsx:27–30](src/app/portal/pump-room/page.tsx); [pump-room-section.tsx:33–36](src/app/portal/pump-room/pump-room-section.tsx).
- Menu label: "Pump room". It uses the same grant as Water tanks.
- Page title: "{RoomType} pump room", or "Pump room". Subtitle: "Backup energy meter, read from the daily EMS report."
- Page shows the pump savings panel: saved since automation, before vs now kWh per KL, and a day list (PROJECT_CONTEXT 2026-11-19 redesign).
- With no meter: "No pump room connected yet".
- Verdict:
  - "Pump room" says where, not what. The page is about electricity saved by automating the pumps.
  - The subtitle's "Backup energy meter" and "EMS report" are internal jargon.
  - Every member with the water_tanks grant sees the tab, even a society with no pump room, where it shows an empty state.

**Billing** (`/portal/billing`)
- Sources: [billing/page.tsx:74,77,137](src/app/portal/billing/page.tsx).
- Page title: "Billing". Subtitle: "Your invoices, as issued by FirsThing."
- Page shows:
  - the payment rating (`#payment-rating`);
  - the latest invoice;
  - the invoice list (released only), with due date, status and a PDF download;
  - "Pay by bank transfer…".
- Verdict: the label fits.
  - The subtitle says "invoices", so "Bills & payments" or "Invoices" would be more resident-like.
  - It overlaps Documents, which also lists released invoice copies ([society-documents.ts:10,38–42](src/lib/society-documents.ts)).

**Documents** (`/portal/documents`)
- Sources: [documents/page.tsx:116–117,123,162,263](src/app/portal/documents/page.tsx).
- Page title: "Documents". Subtitle: "Everything on record for your society, ready to download."
- Page shows:
  - Demo reports
  - Latest inspection
  - Signed agreement
  - filed savings reports, inspection reports, and invoices once released
- Verdict: the label fits.
- Overlaps:
  - invoices appear under both Billing and Documents;
  - the demo report also appears on Home (page.tsx:866).

**Inventory** (`/portal/inventory`)
- Sources: [inventory/page.tsx:162,178,354,381](src/app/portal/inventory/page.tsx).
- Page title: "Inventory". Subtitle: "Every FirsThing device and fitting at your society."
- Page shows:
  - summary tiles by category;
  - lights per circuit (full installation plus demo);
  - Metering;
  - Water monitoring.
- Verdict: "Inventory" is a stock or warehouse word. To a resident it suggests the society's own store. The subtitle states the real meaning, so a better label is "Installed devices" or "Equipment installed".

**Support** (`/portal/support`)
- Sources: [support/page.tsx:53–54,66–88](src/app/portal/support/page.tsx).
- Page title: "Support". Subtitle: "Complaints & requests — raise it here, track it here."
- Page shows Open / In progress / Resolved / Median-to-resolve tiles, and "Your tickets".
- The page itself uses "complaints", "requests" and "tickets". The back office calls the same items "Society requests" (PROJECT_CONTEXT 2026-11-19).
- Verdict: the label is acceptable. "Complaints & requests" is the residents' own phrasing, taken from the page's own subtitle.

**Society admin** (`/portal/admin`)
- Sources: [admin/page.tsx:35–36,38–60](src/app/portal/admin/page.tsx); [committee/page.tsx:6](src/app/portal/committee/page.tsx).
- Page title: "Society admin". Subtitle: "Who from your society can sign in, and what each member can access."
- Page shows:
  - the access editor, which office-bearers can change and others can only view ("View only" chip);
  - the committee and member list.
- The old route `/portal/committee` redirects here.
- Verdict: "admin" sounds like system administration. The page is about committee members' portal logins and access, so "Committee & access" or "Members & access" fits better.

**Share your experience** (`/portal/testimonial`)
- Source: [testimonial/page.tsx:29](src/app/portal/testimonial/page.tsx).
- Page title is the same as the label. The page holds a testimonial form for the homepage.
- Verdict: the label fits, but it is long for a sidebar. It is the only nav entry with no grant (portal-nav-entries.ts:93–94).

**Header and identity links**
- Sources: [portal-shell.tsx:89,97–99](src/app/portal/portal-shell.tsx); [notifications/page.tsx:34–35](src/app/portal/notifications/page.tsx); [account/page.tsx:21–23](src/app/portal/account/page.tsx); [star-societies/page.tsx:28](src/app/portal/star-societies/page.tsx).
- **Bell** → `/portal/notifications`. Title "Notifications". Subtitle "Reports filed, sensor trouble, ticket updates — newest first."
- **"Change password"** link in the sidebar identity block → `/portal/account`. The page title is "Your account", but its only card is "Change password". The link's label and the page title differ.
- **Star partner societies** (`/portal/star-societies`) is reachable only from the dashboard's "See all" link, not from the menu.

### Inferences
- The label set is mostly nouns for FirsThing's service lines and modules (Electricity, Pump room, Inventory) rather than the questions a committee member asks ("how much did we save", "our bills", "what's installed").
- The weakest labels are those where the page's own subtitle reads better than the label:
  - Inventory → "Every FirsThing device and fitting";
  - Society admin → "Who … can sign in";
  - Support → "Complaints & requests".
- **Suggested labels**, a judgement drawn from each page's own copy rather than from user testing:

  | Current label | Suggested label |
  | --- | --- |
  | Inventory | Installed devices |
  | Society admin | Committee & access |
  | Support | Complaints & requests, or Help & requests |
  | Billing | Bills & payments |
  | Pump room | Pump savings, or Pump automation |
  | Electricity | Lighting & meters |
  | Water card on Savings | Pump room savings |

### Gaps
- There is no analytics or usage data in the repo showing which pages residents actually open, so the labels and ordering cannot be validated against behaviour.
- No user testing or resident feedback on the wording was found beyond the user's own comments in PROJECT_CONTEXT.

## Which labels overlap or confuse?

### Takeaway
There are three real overlaps:
- **Savings ↔ Electricity ↔ Home**: savings figures are shown three times.
- **Savings' "Water" card ↔ Pump room**: the same pump savings are shown under two names, and neither name is "water saved".
- **Billing ↔ Documents**: invoices are listed in both.

Water tanks and Pump room are distinct pages (live levels vs pump-energy savings), but they share one grant, so the Pump room tab shows even where no pump room exists.

### Cited Findings
- **Savings uses the same sources as Electricity.**
  - Savings' electricity month and overall series come from `publishedMonthsFor` ([savings/page.tsx:40,87–89](src/app/portal/savings/page.tsx)).
  - Its day series comes from `societyEnergy` ([savings/page.tsx:39,85](src/app/portal/savings/page.tsx)).
  - Electricity's "Billed months" and "Consumption" cards render the same data ([electricity/page.tsx:221,320](src/app/portal/electricity/page.tsx)).
  - The nav comment confirms the deliberate grouping: "Savings, electricity and water together (2026-12-03, user-asked)" ([portal-nav-entries.ts:61](src/app/portal/portal-nav-entries.ts)).
- **Home repeats the same figures again.** It has "Live savings trend" and a total-saved headline ([page.tsx:580](src/app/portal/page.tsx)). The headline became the overall total on 2026-10-02 (PROJECT_CONTEXT).
- **The Savings "Water" card and Pump room show the same pump-savings data.**
  - Savings' water series reads `loadSocietyPumpSavings` ([savings/page.tsx:41,93–100](src/app/portal/savings/page.tsx)).
  - The Pump room page renders the same pump savings view (PROJECT_CONTEXT 2026-11-19).
  - The card subtitle is "Pump room automation" ([savings-view.tsx:101](src/app/portal/savings/savings-view.tsx)), while its title says "Water".
- **Water tanks and Pump room share one grant**, so a member sees both or neither ([portal-nav-entries.ts:68–77](src/app/portal/portal-nav-entries.ts)). The no-pump-room state is an EmptyState ([pump-room-section.tsx:33–36](src/app/portal/pump-room/pump-room-section.tsx)). The no-tank state on Water tanks is the sales pitch ([tanks/page.tsx:266](src/app/portal/tanks/page.tsx)).
- **Invoices are in both Billing and Documents.**
  - Billing lists released invoices ([billing/page.tsx:74](src/app/portal/billing/page.tsx)).
  - Documents lists "Invoice" and "Invoice (other charges)" copies once released ([society-documents.ts:10,38–42](src/lib/society-documents.ts)).
- **Inventory overlaps Electricity on lights.** Inventory shows lights per circuit ([inventory/page.tsx:178](src/app/portal/inventory/page.tsx)), and so does Electricity's "Circuit-wise" card ([electricity/page.tsx:331](src/app/portal/electricity/page.tsx)).

### Inferences
- A resident looking for "how much did we save" has three entry points: Home, Savings and Electricity. Each states the figure slightly differently. Savings has hour/day/month/overall; Electricity has "figures for {month}" and billed months.
- Calling pump-energy savings "Water" risks the reading "we saved X litres". It should be named after the pump room or as electricity used for pumping.
- A society without a pump room sees a menu item that leads to an empty page. Water tanks has its own pitch for that case, but Pump room does not.

### Gaps
- It is not clear whether Documents is meant to hold invoices, or whether Billing should be the only place for them. The code supports both on purpose (release gating), and no design note says which should win.

## Is the order right for what residents look at most?

### Takeaway
The sidebar order is: Savings, Electricity, Water tanks, Pump room, Billing, Documents, Inventory, Support, Society admin, Share your experience. The phone bar shows Home plus the first two of TAB_PRIORITY, which normally means Home · Savings · Electricity: two of three slots on the same topic. Billing and Documents are far more likely day-to-day needs, but they are pushed into "More" on phones. A comment in the code still claims labels avoid "Savings", which is now out of date.

### Cited Findings
- **Sidebar order** is the array order in `portalNavEntries` ([portal-nav-entries.ts:60–95](src/app/portal/portal-nav-entries.ts)).
- **TAB_PRIORITY** is `["savings", "electricity", "documents", "billing", "water", "inventory", "support", "admin"]`, sliced to 2, plus Home ([portal-shell.tsx:71–78](src/app/portal/portal-shell.tsx)).
  - Pump room and Share your experience are not in TAB_PRIORITY at all, so on phones they only appear under "More" (portal-shell.tsx:71).
  - TAB_PRIORITY puts documents before billing, while the sidebar puts billing before documents. The two orderings disagree.
- **The comment is stale.** Above TAB_PRIORITY it reads: "Labels stay the sidebar's own ("Electricity", not the mockup's "Savings")" ([portal-shell.tsx:68–70](src/app/portal/portal-shell.tsx)). "savings" is now the first priority, so the comment is out of date.

### Inferences
- With Savings added, Home · Savings · Electricity spends two of the three phone slots on overlapping savings content. Home · Savings · Billing would cover the three most distinct needs (overview, saving, money owed), with Electricity and Documents under More.
- Recommended order, a judgement: Home · Savings · Billing · Documents · Electricity (lighting & meters) · Water tanks · Pump room · Installed devices · Complaints & requests · Committee & access · Share your experience. Align TAB_PRIORITY to the same order so the sidebar and the phone bar agree.
- Show Pump room only when the society has a pump room meter. That needs a data check in `layout.tsx`, not only the grant.

### Gaps
- There is no click or page-view data in the repo to confirm which pages residents use most. The ordering advice is reasoning from page content and roles, not measurement (PROJECT_CONTEXT 2026-11-19 records the same absence for the admin menu).
