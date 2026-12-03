# Menu names audit — Pinned, Approvals, Societies, Service

Code audit only (no web sources). Menu definitions: `src/components/app-shell.tsx` lines ~110–170. Page headers read from each `src/app/admin/<route>/page.tsx`. All paths below are relative to the repo root.

## Does each label describe the page's main job in words the operations team uses?

### Takeaway
Most labels fit. Eight do not fit cleanly:
- the four Approvals items, whose menu labels and page titles all differ;
- **Timeline**, which is really a date checker;
- **Defaulters**, which also hides those societies' notifications;
- **Customer visits**, whose page title is "<Month> visits";
- **Home**, whose page title is "Home" but whose content is a portfolio overview.

### Cited Findings

**Pinned**
- **Home** (`/admin`) — PageHeader title "Home", subtitle is today's date, with quick links to Societies, Live monitoring and Add stock (`src/app/admin/page.tsx:204-210`). Sections: Deal pipeline (269), Recent leads (325), Needs you (376), Below the agreed band (424), Meters (484), Commissioned savings (567). It is the everyday landing page for every admin. Jump-to still finds it as "portfolio dashboard" (`app-shell.tsx`, `OLD_NAMES["/admin"]`). Label fits as a landing page.
- **Founders' page** (`/admin/founders`) — title "Founders' page", subtitle "What is not on time, across payments, meters, installations, complaints, demos and customer visits." (`founders/page.tsx:385-387`). Cards: Not on time (408/420), Payments (482), Meters (533), Installations (576), Complaints (617), Demos (649), Customer visits (670). Gated by `view_founder_dashboard` (`app-shell.tsx` comment "Manish and Yogesh only"). The label names who it is for, not what it shows. Its job is a lateness report.
- **Tasks** (`/admin/tasks`) — title "Tasks", subtitle "Work set for each other, and the deal's own assignments — one list." (`tasks/page.tsx:90`). Fits.
- **Schedule** (`/admin/schedule`) — title "Schedule", subtitle "Your meetings and site visits." or "Every appointment across the team." (`schedule/page.tsx:106-110`). It also creates meetings (`NewMeetingButton`, line 18). Task-kind entries with a date appear here too (lines 87-89). Fits; "Calendar" would be the common synonym.

**Approvals** (group label "Approvals", `app-shell.tsx` ~line 124)
- **Corrections** (`/admin/approvals`) — page title "Corrections waiting for approval". Subtitle: "Corrections to the demo process, benchmark, light-count change and agreement — anyone else's are queued here until the named account approves them." (`approvals/page.tsx:44-46`).
  - Only the named super-admin account can decide (`approvals/page.tsx:22`, `isSuperAdmin`).
  - The kinds include benchmark override, light-count change recorded/corrected/voided, demo light count, agreement/contract dates, unit electricity rate, load-test override, demo unlock/remove/accept-reject (`src/lib/pending-approval.ts:23-35`).
  - "Corrections" is vague. Several kinds are new acts rather than corrections (benchmark override, light-count change recorded, demo removed, demo unlocked).
  - The URL `/admin/approvals` is generic while the label is specific; renamed from "Pending approvals" on 2026-11-19 (`PROJECT_CONTEXT.md` ~line 9500).
- **Date changes** (`/admin/timeline/requests`) — page title "Date change requests", subtitle "After go-live a recorded date changes only when another admin accepts the request." (`timeline/requests/page.tsx:25-28`). Its back link goes to `/admin/societies` (line 26), not to Timeline or Approvals. Label fits the job. It overlaps with Corrections, which also carries "Agreement / contract dates corrected" (`pending-approval.ts:29`).
- **Visit sign-off** (`/admin/visits/approvals`) — page title "Visits waiting for approval", subtitle "A visit counts only once approved…" (`visits/approvals/page.tsx:24-27`). Back link to `/admin/visits` (line 25). "Sign-off" differs from the page's "approval" wording. The Customer visits page has its own "Waiting for approval" chip (`visits/page.tsx:17`), so the job is reachable from two places.
- **Bill release** (`/admin/billing/release-queue`) — page title "Release queue", subtitle "Months ops has submitted, waiting to be published to their society." (`billing/release-queue/page.tsx:23-26`). Back link to Monthly close (line 24). Jump-to keyword is still "release queue" (`OLD_NAMES`). The label and the title differ. The page releases months (savings report and bill to the society), not just bills.

**Societies**
- **All societies** (`/admin/societies`) — title "Societies". Subtitle: "Societies billing now, oldest billing start first — choose All or a status to see the rest." (`societies/page.tsx:77-79`). The label says "All" but the page opens filtered to Active (billing) societies (commit `76094e1`). Small mismatch.
- **Defaulters** (`/admin/defaulters`) — title "Defaulters". Subtitle: "Societies marked as having stopped paying, or never having paid at all — and their notifications, moved out of the main window." (`defaulters/page.tsx:55-57`). Cards: "Marked a defaulter" (62), plus those societies' meter/billing/inspection/request notifications (94-96). The label fits the list. It hides the second job: the parked notifications.
- **Star partners** (`/admin/star-societies`) — title "Star partner societies". Subtitle explains that on-time payers are shown to other societies with consent and approval (`star-societies/page.tsx:72-74`). It also holds every society's payment rating. Label fits ("star partner" is the product's own term). It also contains approval work (Show / Not now, propose/approve); it is not in the Approvals group.
- **Public pages** (`/admin/public-pages`) — title "Public pages", subtitle "Each society's own page at …/<name> — what its RWA shows residents." (`public-pages/page.tsx:29-31`). Fits.
- **Documents** (`/admin/documents`) — title "Documents", subtitle "File a document against a society…", action "All documents →" (`documents/page.tsx:64-71`). It is mainly an upload screen with the 5 latest filings. Label fits broadly. "File a document" would describe the main job more exactly.
- **Timeline** (`/admin/timeline`) — title "Timeline", subtitle "Every society's recorded dates, checked in order — back from the first invoice once a deal is billed." The chip reads "N with dates to fix" (`timeline/page.tsx:57-60`). The page is a date-consistency checker across societies. "Timeline" alone does not say that. The per-society timeline lives at `/admin/societies/[id]/timeline` (`PROJECT_CONTEXT.md`, "Society timeline" section).
- **Facility management** (`/admin/facility-management`) — title "Facility management", subtitle "The companies that run societies' facilities, the societies each serves, and the people each employs — with history." (`facility-management/page.tsx:26-28`). The label reads like a department or job, not a list of FM companies.

**Service**
- **Customer visits** (`/admin/visits`) — title `${monthLabel(period)} visits`. Subtitle: "Every society needs one approved feedback & upselling visit each month." (`visits/page.tsx:60-65`). Filters: All / No feedback visit yet / Waiting for approval / Done for the month (lines 15-18). Fits. Calling the people "customers" while the rest of the menu says "societies" is inconsistent.
- **Inspections** (`/admin/inspections`) — title "Inspections", subtitle "One monthly visit per society and area — only faulty or notable fixtures are recorded." (`inspections/page.tsx:117-119`). Fits.
- **Society requests** (`/admin/tickets`) — title "Society requests", subtitle "What societies have raised — complaints, device replacements, pickups." (`tickets/page.tsx:94-96`). Label and title match. The route is `/tickets`, and the Founders' page card calls the same items "Complaints" (`founders/page.tsx:617`).
- **Team help desk** (`/admin/help`) — title "Team help desk", subtitle "What the field team sent with the Help button on their phones — questions, bugs, blockers on site and suggestions." (`help/page.tsx:45`). Views: Needs a person / Answered by the AI / Resolved / All (lines 15-18). Fits. It serves the internal team, not societies, so it sits oddly under "Service" beside customer-facing items.

### Inferences
Suggested labels (reasoning in brackets):
- Founders' page → keep, or "Not on time" / "Late items" [what it shows; access already limits who sees it].
- Corrections → "Billing changes" or "Changes to approve" [covers overrides, demo removal and unlocks, which are not corrections; the page title can stay].
- Visit sign-off → "Visit approvals" [matches the page title and the Customer visits chip "Waiting for approval"].
- Bill release → "Release to society", or align the page title to "Bill release" [one name for one queue; "release queue" survives only as a jump-to keyword].
- All societies → "Societies" [the page opens on billing societies, not all; also matches the page title].
- Timeline → "Date checks" or "Dates to fix" [names the job; the per-society chronology can keep "Timeline" on the society page].
- Facility management → "FM companies" [it is a list of companies and their staff].
- Customer visits → "Society visits", or keep and retitle the page "Customer visits · <Month>" [consistent wording between menu and page].
- Documents → "File documents" optional [the main action is filing; "All documents →" is the list].

### Gaps
- No usage or page-view data exists to check which words the operations team actually uses (`PROJECT_CONTEXT.md` ~9500: "there is no page-view data to rank by"). Suggested wording is judgement from the code and UI copy.

## Which labels duplicate, overlap or conflict with another item's job, and which page titles differ from the menu label?

### Takeaway
Six menu labels differ from their page titles. The main overlaps:
- Corrections and Date changes both approve date corrections;
- Visit sign-off duplicates a filter on Customer visits;
- Bill release overlaps Monthly close;
- Defaulters overlaps the notification centre;
- Founders' page repeats Home's Meters card and the Society requests data.

### Cited Findings
Menu label differs from page title:

| Menu label | Page title | Source |
| --- | --- | --- |
| Corrections | "Corrections waiting for approval" | `approvals/page.tsx:45` |
| Date changes | "Date change requests" | `timeline/requests/page.tsx:27` |
| Visit sign-off | "Visits waiting for approval" | `visits/approvals/page.tsx:26` |
| Bill release | "Release queue" | `billing/release-queue/page.tsx:25` |
| All societies | "Societies" | `societies/page.tsx:78` |
| Star partners | "Star partner societies" | `star-societies/page.tsx:73` |
| Customer visits | "<Month> visits" | `visits/page.tsx:61` |

Overlaps:
- **Agreement dates.** Correcting agreement/contract dates goes to Corrections (`pending-approval.ts:29`), while other recorded dates go to Date changes (`timeline/requests/page.tsx:28`). The split between the two queues is not visible from the labels.
- **Visit approval.** Customer visits filter "Waiting for approval" (`visits/page.tsx:17`) shows the same pending visits as Visit sign-off.
- **Release.** Release queue's back link points at Monthly close (`billing/release-queue/page.tsx:24`). `PROJECT_CONTEXT.md` (Monthly close section) says the desk links to and reads back the release state. Release appears in two groups (Approvals and Billing via Monthly close).
- **Notifications.** Defaulters holds notifications moved out of the main notification window (`defaulters/page.tsx:57, 94-96`). The Founders' page also links defaulters ("N more from defaulter societies — Defaulters →", `PROJECT_CONTEXT.md`, "Founders' page follows the defaulter rule").
- **Founders' page.** Its Meters, Complaints and Customer visits cards (`founders/page.tsx:533, 617, 670`) repeat Home's Meters card (`page.tsx:484`), Society requests (`tickets`) and Customer visits (`visits`). This is by design as a summary, but "Complaints" ≠ "Society requests" wording.
- **Back links.** Date change requests backs to `/admin/societies` (`timeline/requests/page.tsx:26`) although its parent in the menu is Approvals and its data comes from Timeline.

### Inferences
- Aligning each page title to its menu label (or the reverse) is a cheap fix for six mismatches.
- Consider stating on each approval page which kinds of change go to which queue. Alternatively, merge Date changes into Corrections as one "Changes to approve" queue, with tabs.
- Use "Society requests" on the Founders' page card instead of "Complaints".

### Gaps
- Not checked: whether jump-to keywords cover every new label's synonym beyond the `OLD_NAMES` list in `app-shell.tsx`.

## Any items in the wrong group for their job?

### Takeaway
Three items sit in a group that does not fit their job:
- Team help desk (an internal support desk) is under Service;
- Timeline (a date-correction checker) is under Societies while its approvals are under Approvals;
- Star partners contains approval work.

### Cited Findings
- Service group comment: "Looking after live societies (2026-11-19): visits, monthly inspections, what societies raise, and what the field team raises." (`app-shell.tsx`, Service group). Team help desk is internal, from the field team's Help button (`help/page.tsx:45`). The grouping was deliberate, but it mixes customer and internal.
- Timeline's chip "N with dates to fix" (`timeline/page.tsx:60`) is a correction workflow. Its request queue is in Approvals (`/admin/timeline/requests`).
- Star partners includes approving showcase listings, gated by the `approve_showcase` permission (`PROJECT_CONTEXT.md`, "Star partner societies" section). Approvals has no entry for it.
- Documents was moved to Societies on purpose because it scopes to a society first (`app-shell.tsx` comment "Asks which society first… (2026-09-20)"). That fits.
- Facility management is under Societies and gated by `showUsers || showPipeline` (`app-shell.tsx`). It is reference data about vendors; Settings or Societies are both defensible.

### Inferences
- Team help desk could move next to Tasks (pinned) or under a separate "Team" heading, or keep the group and rename it "Service & support".
- Add Star partner approvals to the Approvals group (with a count), keeping the Star partners page under Societies.
- Timeline can stay under Societies if renamed "Date checks". Its request queue in Approvals already links the two.

### Gaps
- Who uses Team help desk day to day (operations vs the bug-report receivers) is not recorded beyond the routing rules in `PROJECT_CONTEXT.md` ("Help from the field app").
