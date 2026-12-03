# Rename eighteen labels, move four pages

Most of FirsThing's menu labels already match their pages. Of roughly 45 back-office entries and 10 customer-portal entries, about two thirds carry a label that is identical to the page's own title and describes the page's job. The problems cluster in a few places. **Four back-office labels name the wrong thing**:
- "Deviations" is blueprint jargon for a queue that nothing in the live billing path writes to, so it is always empty.
- "Monthly uploads" names an action rather than the meter readings it collects.
- "Who holds what" sounds like every stock location, but covers only stock issued to employees.
- "Data corrections" in Settings shares its key word with "Corrections" in Approvals, a different job.

**Four items sit in the wrong group**:
- Field work is under Deals, a group that field accounts are deliberately kept out of.
- Testimonials and Homepage results are website content, not deals.
- Public pages is website content filed under Societies.

**Seven labels differ from their page's title**, all four Approvals queues among them. In the portal, five labels use FirsThing's internal nouns rather than what a committee member is looking for: "Inventory", "Society admin", "Pump room", "Billing" and "Electricity". The Savings tab's "Water" card shows electricity saved by the pump room, which a resident will read as water saved. The fix is cheap and does not touch permissions: change 18 labels, move four pages, hide one dormant item, retitle a handful of pages so that title and label agree, and keep every old label as a jump-to keyword. Every verdict rests on reading the code and page copy. FirsThing has no page-view or vocabulary data, so the wording is judgement and should be checked with a short card sort.

## Two thirds of labels already match, and the misses share four causes

The audit read the menu definitions in `app-shell.tsx`, the portal entries in `portal-nav-entries.ts`, and the header of every page they open ([app-shell.tsx](src/components/app-shell.tsx); [portal-nav-entries.ts](src/app/portal/portal-nav-entries.ts)). The failures fall into four patterns, and each needs a different fix.

**The label names an internal concept instead of the job.** "Deviations" comes from the CAP-05 "deviation review" in the blueprint. The page needs a whole sentence of empty-state text to explain that it means a circuit-month whose savings fell outside the contracted band ([deviations/page.tsx](src/app/admin/billing/deviations/page.tsx)). "Live monitoring" suggests real-time telemetry. Its own code comment says the actual question is "are we holding the benchmark we bill on" ([live-monitoring/page.tsx](src/app/admin/live-monitoring/page.tsx)). "Inventory" and "Society admin" in the portal are a warehouse word and a system-administration word for pages whose own subtitles say "Every FirsThing device and fitting at your society" and "Who from your society can sign in, and what each member can access" ([inventory/page.tsx](src/app/portal/inventory/page.tsx); [portal admin/page.tsx](src/app/portal/admin/page.tsx)). In every one of these cases the page's own subtitle is a better label than the label is.

**The label promises a wider or narrower scope than the page delivers.** "All societies" opens filtered to billing societies ([societies/page.tsx](src/app/admin/societies/page.tsx)). "Who holds what" covers only open issue slips, while "what is where" is a card on the Stock page ([custody/page.tsx](src/app/admin/inventory/custody/page.tsx)). "Timeline" in the sidebar is a cross-society checker whose chip reads "N with dates to fix" ([timeline/page.tsx](src/app/admin/timeline/page.tsx)). "Bill release" releases the whole month, savings report and bill together ([release-queue/page.tsx](src/app/admin/billing/release-queue/page.tsx)).

**One word does two jobs.** "Corrections" (Approvals) and "Data corrections" (Settings) are unrelated ([settings/corrections/page.tsx](src/app/admin/settings/corrections/page.tsx)). The Savings tab's "Water" card measures "the pump room's electricity per kilolitre before automation", which is electricity, not water ([savings-view.tsx](src/app/portal/savings/savings-view.tsx)).

**The label and the page title simply disagree.** This is the cheapest fix of the four. The menu says "Bill release" and the page says "Release queue". "Visit sign-off" opens "Visits waiting for approval". "Scan" opens "Scan stock". "Monthly email" opens "Monthly email template". In the portal, "Change password" opens "Your account" ([visits/approvals/page.tsx](src/app/admin/visits/approvals/page.tsx); [scan/page.tsx](src/app/admin/inventory/scan/page.tsx); [account/page.tsx](src/app/portal/account/page.tsx)).

Behind all four sits one design rule that also governed the earlier reorganisation. IBM Carbon caps a left panel at two tiers ([Carbon UI shell left panel](https://carbondesignsystem.com/components/UI-shell-left-panel/usage/)). NN/g warns that deep or crowded hierarchies push designers into generic labels and advises choosing the words users actually use, confirmed by a card sort ([NN/g: Flat vs. Deep](https://www.nngroup.com/articles/flat-vs-deep-hierarchy/)). The renames below follow that advice by lifting wording from each page's own copy.

## Every back-office item, judged against its page

Verdicts use four words:
- **fits**: keep the label;
- **rename**: same place, new label;
- **move**: a different group, with or without a rename;
- **hide**: take it off the menu but keep the page reachable.

"Title" means the page's `PageHeader` title.

### Pinned and Approvals

| Current label | What the page actually does | Verdict | Recommended label |
|---|---|---|---|
| Home | Landing page: today's date, deal pipeline, recent leads, "Needs you", below-band circuits, meters, commissioned savings ([admin/page.tsx](src/app/admin/page.tsx)) | fits | Home |
| Founders' page | Lateness report across payments, meters, installations, complaints, demos, visits; gated to two people ([founders/page.tsx](src/app/admin/founders/page.tsx)) | fits | Founders' page (its card "Complaints" should read "Society requests") |
| Tasks | One list of work set for each other plus deal assignments ([tasks/page.tsx](src/app/admin/tasks/page.tsx)) | fits | Tasks |
| Schedule | Meetings and site visits, and a way to create a meeting ([schedule/page.tsx](src/app/admin/schedule/page.tsx)) | fits | Schedule |
| Field work *(now under Deals)* | Surveys, replacements and installations assigned to you, or every deal's field work for operations ([field/page.tsx](src/app/admin/field/page.tsx)) | move | Field work, pinned after Schedule |
| Corrections | Named-account approval of benchmark overrides, light-count changes, demo removals and unlocks, agreement dates, unit rate, load-test overrides ([approvals/page.tsx](src/app/admin/approvals/page.tsx); [pending-approval.ts](src/lib/pending-approval.ts)) | rename | Billing changes, with title "Billing changes to approve" |
| Date changes | Requests to change a recorded date after go-live, accepted by another admin ([timeline/requests/page.tsx](src/app/admin/timeline/requests/page.tsx)) | fits | Date changes, with title "Date changes to approve" and the back link to Approvals |
| Visit sign-off | Customer visits awaiting approval ([visits/approvals/page.tsx](src/app/admin/visits/approvals/page.tsx)) | rename | Visit approvals |
| Bill release | Submitted months awaiting the accountant's release of report and bill ([release-queue/page.tsx](src/app/admin/billing/release-queue/page.tsx)) | rename | Release to society, with title "Release to society" |

Field work is the most consequential move in the whole audit. Every other Deals item is gated by `showPipeline`, but Field work is gated by `showField`. So a field-only account sees a "Deals" group holding nothing but Field work, even though field accounts are redirected away from deal pages by design ([app-shell.tsx](src/components/app-shell.tsx)). Like Tasks, Field work is a personal work list with a team-wide view for operations, which is why it belongs beside Tasks and Schedule.

"Corrections" undersells its queue. Several of its kinds are new acts rather than corrections: overriding a benchmark, recording a light-count change, removing or unlocking a demo. What they share is that each changes a figure someone is billed on ([pending-approval.ts](src/lib/pending-approval.ts)).

There is one structural overlap that no rename fixes. An agreement or contract date correction goes to Corrections, while every other recorded date goes to Date changes. Nothing on either page says so. Each approval page should state in one line which kinds it holds, and neither should be merged blind.

### Societies and Service

| Current label | What the page actually does | Verdict | Recommended label |
|---|---|---|---|
| All societies | Society list, opens on billing societies with status chips ([societies/page.tsx](src/app/admin/societies/page.tsx)) | rename | Societies |
| Defaulters | Societies marked as defaulters, plus their notifications parked out of the main window ([defaulters/page.tsx](src/app/admin/defaulters/page.tsx)) | fits | Defaulters |
| Star partners | Payment ratings, the showcase and its approvals ([star-societies/page.tsx](src/app/admin/star-societies/page.tsx)) | fits | Star partners |
| Public pages | Each society's public page at firsthing.earth/&lt;name&gt; ([public-pages/page.tsx](src/app/admin/public-pages/page.tsx)) | move | Public pages, under Sales |
| Documents | Filing desk with the five latest filings; full list one click away ([documents/page.tsx](src/app/admin/documents/page.tsx)) | fits | Documents |
| Timeline | Cross-society check of recorded dates in order, counting dates to fix ([timeline/page.tsx](src/app/admin/timeline/page.tsx)) | rename | Date checks |
| Facility management | The FM companies, the societies each serves, the people each employs ([facility-management/page.tsx](src/app/admin/facility-management/page.tsx)) | rename | FM companies |
| Customer visits | "&lt;Month&gt; visits": each society's required monthly feedback visit ([visits/page.tsx](src/app/admin/visits/page.tsx)) | rename | Society visits, with title "Society visits · &lt;Month&gt;" |
| Inspections | Monthly inspection per society and area ([inspections/page.tsx](src/app/admin/inspections/page.tsx)) | fits | Inspections |
| Society requests | Complaints, replacements and pickups raised by societies ([tickets/page.tsx](src/app/admin/tickets/page.tsx)) | fits | Society requests |
| Team help desk | What the field team sent through the phone app's Help button ([help/page.tsx](src/app/admin/help/page.tsx)) | fits | Team help desk |

The earlier recommendation was to move Timeline to a society tab. That needs correcting. The sidebar's `/admin/timeline` is not the per-society chronology. It is a **cross-society queue of dates to fix**, and by the rule the earlier work set (cross-society queues keep sidebar slots) it stays. The per-society chronology at `/admin/societies/[id]/timeline` keeps the name "Timeline" as a society tab ([timeline/page.tsx](src/app/admin/timeline/page.tsx)). Calling the sidebar item "Date checks" separates the two and makes its relationship to "Date changes" in Approvals obvious.

"Customer visits" is the only label in the menu that calls societies "customers", so it should become "Society visits".

Team help desk sits a little oddly among customer-facing items, because the page serves FirsThing's own field staff. It fits the group's stated purpose, though: looking after live societies, including "what the field team raises" ([app-shell.tsx](src/components/app-shell.tsx)). Moving it would push the pinned block toward Carbon's crowding limit for little gain.

### Lighting, Water and Billing

| Current label | What the page actually does | Verdict | Recommended label |
|---|---|---|---|
| Live monitoring | Billing circuits by society: benchmark % against measured savings since billing start, below-band count ([live-monitoring/page.tsx](src/app/admin/live-monitoring/page.tsx)) | rename | Savings vs benchmark |
| Meters | SONOFF meters mirrored from eWeLink, their health and circuit assignment ([meters/page.tsx](src/app/admin/meters/page.tsx)) | fits | Meters (optionally "Energy meters") |
| Monthly uploads | Which billable circuits lack readings this month; upload to fill days no meter covers ([readings/page.tsx](src/app/admin/readings/page.tsx)) | rename | Monthly readings |
| Demo monitoring | Demos still establishing a benchmark, each one's next step, and the out-of-band review queue ([demo-monitoring/page.tsx](src/app/admin/demo-monitoring/page.tsx)) | rename | Demos in progress |
| Device catalog | Original fixtures and replacement fittings, with their compatibility mapping ([device-catalog/page.tsx](src/app/admin/device-catalog/page.tsx)) | rename | Light fittings catalog |
| Water tanks | Tuya tank sensors and the society each serves ([water-tanks/page.tsx](src/app/admin/water-tanks/page.tsx)) | fits | Water tanks |
| Pump rooms | EMS pump-room meter emails classified once, then read daily ([pump-rooms/page.tsx](src/app/admin/pump-rooms/page.tsx)) | fits | Pump rooms |
| *(new)* | Monthly savings reports library, as recommended earlier | add | Savings reports |
| Monthly close | Per society: publish report, release bill, email both ([billing/close/page.tsx](src/app/admin/billing/close/page.tsx)) | fits | Monthly close |
| Invoice intake | Zoho invoices read, reviewed, submitted, filed or recorded as retail ([billing/intake/page.tsx](src/app/admin/billing/intake/page.tsx)) | fits | Invoice intake |
| Sent emails | Every email the app sent, readable and resendable ([emails/page.tsx](src/app/admin/emails/page.tsx)) | fits | Sent emails |
| Deviations | Out-of-band circuit-months, raised only by the phase-two billing run that the live path never calls ([deviations/page.tsx](src/app/admin/billing/deviations/page.tsx); [billing/actions.ts](src/app/admin/billing/actions.ts)) | hide | (off the menu until phase two; keep "deviations" as a jump-to keyword) |
| Retail customers | Customers billed for items sold directly, and their invoices ([retail-customers/page.tsx](src/app/admin/retail-customers/page.tsx)) | fits | Retail customers |

The earlier report recommended moving Device catalog to Settings. The code shows that **it was moved out of Settings into Lighting on 2026-10-17 after the user caught it**, so it stays in Lighting, last in the group, under a label that says it holds light fittings ([app-shell.tsx](src/components/app-shell.tsx)). "Device" also collides with Inventory's item types, which is a second reason for the rename.

Deviations is the only item whose problem is that it is dormant rather than mislabelled. `runCalculation` is the only code that creates a deviation review, and it is no longer called in the live monthly path ([billing/actions.ts](src/app/admin/billing/actions.ts)). So the page's "every circuit-month measured inside its band" message reassures falsely. Out-of-band months currently surface in three places: demo reviews (now under "Demos in progress"), live band alerts, and the release queue's basis-regression check. A fourth, permanently empty entry only teaches staff to ignore it.

"Monthly readings" restores the word users will search for. The earlier rename away from "Readings" was meant to stop it being read as a synonym for Meters ([readings/page.tsx](src/app/admin/readings/page.tsx)). "Monthly" keeps that distinction, and "readings" names the data. Today none of Live monitoring, Meters or Monthly uploads contains the word "readings", and jump-to has no keyword for it.

### Deals, Inventory and Settings

| Current label | What the page actually does | Verdict | Recommended label |
|---|---|---|---|
| Leads & pipeline | Every deal by stage, including billing ones ([pipeline/page.tsx](src/app/admin/pipeline/page.tsx)) | fits | Leads & pipeline |
| Website enquiries | Requests from the homepage assessment form ([marketing-enquiries/page.tsx](src/app/admin/marketing-enquiries/page.tsx)) | fits | Website enquiries |
| Testimonials | Publish, hold or reject society testimonials for the homepage ([homepage/testimonials/page.tsx](src/app/admin/homepage/testimonials/page.tsx)) | fits (group renamed) | Testimonials |
| Homepage results | Which societies are featured on the homepage, ranked by savings, with pin and hold ([homepage/societies/page.tsx](src/app/admin/homepage/societies/page.tsx)) | rename | Featured societies |
| Stock | Code search, what is where, warranty ending, batches ([inventory/page.tsx](src/app/admin/inventory/page.tsx)) | fits | Stock |
| Issue stock | Issue slip to an employee's custody ([inventory/issue/page.tsx](src/app/admin/inventory/issue/page.tsx)) | fits | Issue stock |
| Who holds what | Open issue slips per employee, with overdue status ([custody/page.tsx](src/app/admin/inventory/custody/page.tsx)) | rename | Stock with employees |
| Receive stock | Record a delivery against a supplier invoice ([inventory/receive/page.tsx](src/app/admin/inventory/receive/page.tsx)) | fits | Receive stock |
| Procurement planning | What signed deals still need against free stock; also lights for Purchase requirements ([inventory/planning/page.tsx](src/app/admin/inventory/planning/page.tsx)) | fits | Procurement planning (add "Purchase requirements" to jump-to) |
| Scan | Camera scanner to open or move units ([scan/page.tsx](src/app/admin/inventory/scan/page.tsx)) | rename | Scan stock |
| Settings → Admin users | Back-office accounts ([users/page.tsx](src/app/admin/users/page.tsx)) | fits | Admin users |
| Settings → Member positions | Positions for *society* members, filed under "Team" ([settings/positions/page.tsx](src/app/admin/settings/positions/page.tsx)) | rename | Society member positions |
| Settings → Monthly email | Edits the close email's template ([settings/monthly-email/page.tsx](src/app/admin/settings/monthly-email/page.tsx)) | rename | Monthly email template |
| Settings → Offices, suppliers & items | Inventory setup ([inventory/setup/page.tsx](src/app/admin/inventory/setup/page.tsx)) | fits | Offices, suppliers & items |
| Settings → Google Calendar | Calendar integration ([settings/google-calendar/page.tsx](src/app/admin/settings/google-calendar/page.tsx)) | fits | Google Calendar |
| Settings → Google Gmail | Reads the pump-room mailbox only ([settings/google-gmail/page.tsx](src/app/admin/settings/google-gmail/page.tsx)) | rename | Pump-room mailbox (Gmail) |
| Settings → Zoho Invoice | Zoho integration ([settings/zoho/page.tsx](src/app/admin/settings/zoho/page.tsx)) | fits | Zoho Invoice |
| Settings → Email | AWS SES sending setup; its subtitle wrongly says email goes only on release ([settings/email/page.tsx](src/app/admin/settings/email/page.tsx)) | rename | Email sending (AWS SES), and fix the subtitle |
| Settings → Data corrections | Temporary operations-only cleanup switches ([settings/corrections/page.tsx](src/app/admin/settings/corrections/page.tsx)) | rename | Cleanup switches |
| *(missing)* Water tank API | Tuya integration, reachable only from a button on Water tanks ([water-tanks/settings/page.tsx](src/app/admin/water-tanks/settings/page.tsx)) | add to Settings | Water tank API (Smart Life), under Integrations |

"Homepage results" borrows the homepage section's own heading, "Real Buildings. Measurable Results.", rather than naming the job of choosing which societies are featured there.

With Field work gone, everything left in Deals is selling: leads, enquiries, and the public website that generates them. Renaming the group "Sales" is more honest than keeping "Deals" over a set of website pages. It also keeps the earlier recommendation that Public pages join Testimonials and Featured societies as one website set, without adding a ninth group. A separate "Website" group was weighed and rejected, because it would push the menu past the roughly seven to nine top-level destinations at which hub-and-spoke navigation starts to strain ([Pattern Playground: Hub and spoke](https://pattern-playground.onrender.com/patterns/hub-and-spoke)).

## The portal labels describe modules, not questions residents ask

The portal's order is Home, Savings, Electricity, Water tanks, Pump room, Billing, Documents, Inventory, Support, Society admin, Share your experience ([portal-nav-entries.ts](src/app/portal/portal-nav-entries.ts)). Most of those are names of FirsThing's service lines and modules. A committee member asks "how much did we save", "what do we owe", "what did you install" and "who can log in".

| Current label | What the page actually does | Verdict | Recommended label |
|---|---|---|---|
| Home | "Good day, &lt;name&gt;": total saved, savings trend, circuits, billing, inspection, tanks, activity, demo report ([portal page.tsx](src/app/portal/page.tsx)) | fits | Home |
| Savings | "Your savings": hour/day/month/overall, a combined total, electricity and pump-room cards ([savings/page.tsx](src/app/portal/savings/page.tsx)) | fits | Savings (rename its "Water" card to "Pump room savings") |
| Electricity | Billed months, consumption, circuit-wise lights and saving, meters, light-count history ([electricity/page.tsx](src/app/portal/electricity/page.tsx)) | rename | Lighting & meters |
| Water tanks | Live tank levels by setup and tower; sales pitch when there are none ([tanks/page.tsx](src/app/portal/tanks/page.tsx)) | fits | Water tanks |
| Pump room | Electricity saved by pump automation, before vs now kWh per kilolitre; empty state when there is no room ([pump-room/page.tsx](src/app/portal/pump-room/page.tsx); [pump-room-section.tsx](src/app/portal/pump-room/pump-room-section.tsx)) | rename + hide when absent | Pump savings |
| Billing | Payment rating, latest invoice, invoice list with PDFs ([billing/page.tsx](src/app/portal/billing/page.tsx)) | rename | Bills & payments |
| Documents | Demo reports, inspection, agreement, filed reports and released invoices ([documents/page.tsx](src/app/portal/documents/page.tsx)) | fits | Documents |
| Inventory | Every FirsThing device and fitting at the society ([inventory/page.tsx](src/app/portal/inventory/page.tsx)) | rename | Installed devices |
| Support | "Complaints & requests — raise it here, track it here" ([support/page.tsx](src/app/portal/support/page.tsx)) | rename | Complaints & requests |
| Society admin | Who can sign in and what each member can access ([portal admin/page.tsx](src/app/portal/admin/page.tsx)) | rename | Committee & access |
| Share your experience | Testimonial form for the homepage ([testimonial/page.tsx](src/app/portal/testimonial/page.tsx)) | fits | Share your experience (last) |
| "Change password" link | Opens "Your account", whose only card is the password form ([account/page.tsx](src/app/portal/account/page.tsx)) | rename the page | Keep the link; retitle the page "Change password" |
| Star partner societies | Full showcase list, reached only from the dashboard's "See all" ([star-societies/page.tsx](src/app/portal/star-societies/page.tsx)) | hide (as now) | Off the menu |

**Renaming Electricity reverses an earlier call, and the reason is new.** The earlier recommendation kept "Electricity" in the portal on purpose, because residents read kilowatt-hours rather than fittings. The Savings tab added on 2026-12-03 now holds the hour, day, month and overall savings view, and it reads the same sources as Electricity's billed-months and consumption cards ([savings/page.tsx](src/app/portal/savings/page.tsx); [portal-nav-entries.ts](src/app/portal/portal-nav-entries.ts)). With Savings answering "what did we save", the only content left distinctive to the Electricity page is circuits, meters and light counts. "Lighting & meters" says exactly that. It also matches the back office's "Lighting" group, and it no longer implies the page holds the pump room's electricity.

The Water/pump wording is the portal's one real risk of a false reading. The Savings card titled "Water" and subtitled "Pump room automation" reports rupees of electricity saved in pumping ([savings-view.tsx](src/app/portal/savings/savings-view.tsx)). The Pump room page's subtitle, "Backup energy meter, read from the daily EMS report", is back-office jargon ([pump-room/page.tsx](src/app/portal/pump-room/page.tsx)). Naming both "Pump room savings" or "Pump savings" removes the litre reading.

Because Water tanks and Pump room share one grant, a society with tanks but no pump room sees a menu item that leads to an empty page ([portal-nav-entries.ts](src/app/portal/portal-nav-entries.ts)). The nav should hide Pump savings when the society has no pump-room meter, which needs a data check in the portal layout, not only the grant.

The phone tab bar compounds the overlap. It shows Home plus the first two of `TAB_PRIORITY`, which today gives Home · Savings · Electricity: two of three slots on savings. Its comment still claims the labels avoid "Savings" ([portal-shell.tsx](src/app/portal/portal-shell.tsx)). Home · Savings · Bills & payments covers the three most distinct needs: overview, saving, and money owed.

## Six overlaps that renaming alone will not fix

Some duplication is deliberate summary: Home's cards, and the Founders' page's Meters, Complaints and Visits cards ([founders/page.tsx](src/app/admin/founders/page.tsx)). Six other overlaps leave a user unsure where the one true place is. The polyhierarchy rule from the earlier work still applies: many places to view, one canonical place to act ([NN/g: Polyhierarchies](https://www.nngroup.com/articles/polyhierarchy/)).

**Approvals queues.**
- Billing changes and Date changes both approve date corrections. Agreement dates go to the first; every other date goes to the second ([pending-approval.ts](src/lib/pending-approval.ts)). Each page should state its scope in one line.
- Visit approvals duplicates the "Waiting for approval" chip on Society visits ([visits/page.tsx](src/app/admin/visits/page.tsx)). That is acceptable as a view; the action should happen in one place.

**Release.** Release to society sits in Approvals while Monthly close reads its state back. Its back link already points at Monthly close, which is correct ([release-queue/page.tsx](src/app/admin/billing/release-queue/page.tsx)).

**"Out of band".** Demos in progress (demo out of band), Deviations (billed month, dormant) and band alerts (live circuit) all answer it ([demo-monitoring/page.tsx](src/app/admin/demo-monitoring/page.tsx)). Hiding Deviations reduces this to two surfaces, each with its own stage.

**Stock location.** Stock with employees is a subset of the Stock page's "What is where" card ([inventory/page.tsx](src/app/admin/inventory/page.tsx)). The rename makes the subset explicit.

**Portal invoices.** Bills & payments and Documents both list invoices ([society-documents.ts](src/lib/society-documents.ts)). Bills & payments should be canonical, and Documents should label its copies "Invoice copies".

**Portal savings.** Home, Savings and Lighting & meters each restate the saving. After the rename, Savings is the one place for figures, and the other two should link to it.

Seven page titles should change so that title and label agree: "Billing changes to approve", "Date changes to approve", "Visits waiting for approval" (label Visit approvals), "Release to society", "Society visits · &lt;Month&gt;", "Scan stock" (label now matches), and the portal's "Change password". Monthly close's "&lt;Month&gt; close" and Star partners' "Star partner societies" are harmless variants and can stay.

## The consolidated menus

Both menus keep every page reachable and every permission gate unchanged. Every renamed label goes into the jump-to old-name keywords, as on 2026-11-19 ([app-shell.tsx](src/components/app-shell.tsx)). Order within groups is by role cadence, because there is no usage data.

### Back office

| Block | Group | Items, in order | Changes from today |
|---|---|---|---|
| Pinned | — | Home · Founders' page · Tasks · Schedule · Field work | Field work moved up from Deals |
| | **Approvals** | Billing changes · Date changes · Visit approvals · Release to society | Three renames; pages retitled to match |
| Work | **Societies** | Societies · Defaulters · Star partners · Facility management → FM companies · Documents · Date checks | "All" dropped; Timeline → Date checks; Public pages → Sales; per-society Timeline is a society tab |
| | **Lighting** | Savings vs benchmark · Meters · Monthly readings · Demos in progress · Light fittings catalog | Four renames; catalog stays in Lighting (not Settings) |
| | **Water** | Water tanks · Pump rooms | Unchanged |
| | **Billing** | Savings reports · Monthly close · Invoice intake · Sent emails · Retail customers | Savings reports added (earlier recommendation); Deviations hidden |
| | **Service** | Society visits · Inspections · Society requests · Team help desk | Customer visits → Society visits |
| | **Sales** *(was Deals)* | Leads & pipeline · Website enquiries · Testimonials · Featured societies · Public pages | Group renamed; Homepage results → Featured societies; Public pages joins |
| | **Inventory** | Stock · Issue stock · Stock with employees · Receive stock · Procurement planning · Scan stock | Two renames |
| Bottom | **Settings** | Team: Admin users, Society member positions · Business: Monthly email template, Offices, suppliers & items · Integrations: Google Calendar, Pump-room mailbox (Gmail), Zoho Invoice, Email sending (AWS SES), Water tank API (Smart Life) · Data: Cleanup switches | Four renames; Water tank API added |

This keeps eight groups plus Settings, the same count as today, while the earlier recommendation's society-page tabs absorb per-society detail. The difference from that recommendation lies in three corrections the code forced:
- **Device catalog stays in Lighting**, because the user already moved it out of Settings.
- **The cross-society "Date checks" queue keeps a sidebar slot**, while only the per-society Timeline becomes a tab.
- **Field work moves to the pinned block**, and Deals becomes Sales.

### Customer portal

| Position | Label | Shown when | Changes from today |
|---|---|---|---|
| 1 (phone tab) | Home | always | — |
| 2 (phone tab) | Savings | electricity or water grant | "Water" card → "Pump room savings" |
| 3 (phone tab) | Bills & payments | billing grant | Renamed; moved up from sixth |
| 4 | Documents | documents grant | Invoices labelled "Invoice copies" |
| 5 | Lighting & meters | electricity grant | Renamed from Electricity |
| 6 | Water tanks | water grant | — |
| 7 | Pump savings | water grant **and** a pump-room meter exists | Renamed; hidden without a pump room |
| 8 | Installed devices | inventory grant | Renamed from Inventory |
| 9 | Complaints & requests | tickets grant | Renamed from Support |
| 10 | Committee & access | admin grant | Renamed from Society admin |
| 11 | Share your experience | always | Kept last |

`TAB_PRIORITY` should follow the same order, so that the sidebar and the phone bar no longer disagree about Documents and Billing. Its stale comment should go ([portal-shell.tsx](src/app/portal/portal-shell.tsx)).

## Conclusion

The audit's main finding is that FirsThing's labels drift whenever a page changes job but keeps its name. The pattern recurs:
- Monthly uploads became a gap-fill once meters projected readings on their own.
- Deviations went dormant when invoice-first billing replaced the readings run.
- Electricity lost its savings role the day the Savings tab arrived.
- Timeline split into a per-society chronology and a cross-society checker.

A one-line rule would prevent the next round: **whenever a page's subtitle is rewritten, the menu label and the page title are rewritten in the same change.** In nearly every case here the subtitle already said the right thing. Making that a review habit costs nothing and keeps the jump-to keyword list, not the menu, as the record of old names.

The label changes are low-risk. The three changes that alter what people see are not:
- hiding Deviations;
- hiding Pump savings for societies without a pump room;
- moving Field work out of Deals.

Each removes an item someone may have learned to click. These three, together with the contested "Lighting & meters" and "Sales" wording, are what a fifteen-minute closed card sort with five to eight staff and two or three committee members should test before the labels harden ([NN/g: Flat vs. Deep](https://www.nngroup.com/articles/flat-vs-deep-hierarchy/)).
