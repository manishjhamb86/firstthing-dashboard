# Spare light stock at societies — codebase fit

Read-only survey of the FirsThing repo (branch `main`, 2026-12-08). Sources are repository files; "Source" links are repo-relative paths. Line numbers are approximate as of this date.

## 1. Where the agreed spare count already lives

### Takeaway
The number of spare lights a society is owed is already captured per deal — `Offer.spareStockCount` and `ContractTermVersion.spareStockCount` — but it is only displayed on deal/agreement screens. Nothing reads it into stock, the portal, or alerts.

### Cited Findings
- `Offer.spareStockCount Int @default(0) @map("spare_stock_count")` — [prisma/schema.prisma ~L2182](../../../../prisma/schema.prisma)
- `ContractTermVersion.spareStockCount Int @default(0)` (versioned with the contract terms, beside tolerance/pricing) — [prisma/schema.prisma ~L2341](../../../../prisma/schema.prisma)
- Captured on the offer worksheet as "Spare lights as per agreement" (hint "No default, agreed per society.") — [src/app/admin/pipeline/[id]/offer/offer-form.tsx L466](../../../../src/app/admin/pipeline/[id]/offer/offer-form.tsx); validated as a whole number ≥0 and carried through `createOffer/updateOffer/correctAcceptedOfferTerms` (old values to ChangeLog) — [src/app/admin/pipeline/[id]/offer/actions.ts L176, L547, L602–635](../../../../src/app/admin/pipeline/[id]/offer/actions.ts)
- Copied into contract terms v1 at agreement — [src/app/admin/pipeline/[id]/agreement/actions.ts L266](../../../../src/app/admin/pipeline/[id]/agreement/actions.ts); shown on the agreement page (L332) and printed agreement ("Contracted spare stock") — [src/app/admin/pipeline/[id]/agreement/print/page.tsx L84](../../../../src/app/admin/pipeline/[id]/agreement/print/page.tsx)
- The AI agreement reader extracts it and the confirm step writes it (Gaur Saundaryam: 50 spare lights) — [src/app/admin/pipeline/[id]/agreement/agreement-read-panel.tsx L98–219](../../../../src/app/admin/pipeline/[id]/agreement/agreement-read-panel.tsx); [PROJECT_CONTEXT.md ~L10203–10217](../../../../PROJECT_CONTEXT.md)
- Grep: no other reader of `spareStockCount` in `src/lib/**` (not in stock planning, portal, notifications) — repo-wide grep of `spareStockCount`.

### Inferences
- The "N spare lights" target per society should be read from the contract's term version in force (per deal; a society with several lighting deals would sum them, or the feature picks per deal). A society-level override field does not exist.
- Spares are per light **type** in reality (the replacement device), but `spareStockCount` is one integer per deal — no split by fitting.

### Gaps
- Whether spares should be split by light model/fitting is not modelled anywhere.

## 2. Inventory ledger: models, kinds, and what applies to spares

### Takeaway
A full append-only stock ledger exists (item types, batches, serial units, locations incl. one `site` per society and one `employee` custody per staff member, movements, issue slips). `IssuePurpose` already has `replacement` and `spare_on_site`, but there is no unit status meaning "held on site as a spare" — any unit put at a site becomes `deployed` and is counted as installed.

### Cited Findings
- `InventoryTracking { serial, length, quantity }`; `StockLocationKind { office, site /* one per society, created on first deployment */, employee /* adminUserId */ }` — [prisma/schema.prisma ~L5175–5199](../../../../prisma/schema.prisma)
- `InventoryUnitStatus { in_stock, deployed, faulty, sent_for_repair, returned_to_supplier, scrapped, lost, written_off }` — [prisma/schema.prisma ~L5201](../../../../prisma/schema.prisma)
- `StockMovementKind { receive, transfer, deploy, return_to_office @map("return"), mark_faulty @map("fault"), send_for_repair, repair, return_to_supplier, scrap, lost, adjust, issue }` — [prisma/schema.prisma ~L5221](../../../../prisma/schema.prisma)
- `InventoryItemType` (name, category, tracking, unit, `deviceTypeId` → light catalog), `StockLocation` (kind, `societyId @unique`, `adminUserId @unique`), `InventoryBatch` (code B{YYMM}-{nnn}, `historical`, `receivedAtLocationId`), `InventoryUnit` (code {batch}-{nnnnn}, status, `locationId`, `circuitId`, `deployedOn`), `StockMovement` ("The ledger. Never edited — a correction is a new movement"; `kind, on, itemTypeId, batchId?, unitId?, quantity, fromLocationId?, toLocationId?, circuitId?, reason?, recordedById, issueSlipId?`) — [prisma/schema.prisma ~L5240–5475](../../../../prisma/schema.prisma)
- `StockRequirement` (society × item typed quantity, `@@unique([societyId,itemTypeId])`), `PurchaseRequirement`/lines — [prisma/schema.prisma ~L5479–5545](../../../../prisma/schema.prisma)
- `IssuePurpose { full_installation, demo_installation, replacement, spare_on_site }`; `IssueSlip` (code IS-{YYMM}-{nnn}, `employeeId, fromLocationId, societyId, purpose, issuedOn, dueOn, closedAt`) — [prisma/schema.prisma ~L5546–5582](../../../../prisma/schema.prisma). Labels: `replacement: "Replacement of a faulty unit"`, `spare_on_site: "Spare kept on site"` — [src/lib/stock-workflow-labels.ts](../../../../src/lib/stock-workflow-labels.ts). Purpose is only a label: grep shows no branch on `purpose` in `stock-workflow.ts` beyond validating it.
- Light item types are seeded **serial** (`'inv-it-light-' || md5(name)`, category `light`, `device_type_id` = catalog replacement light) — [prisma/migrations/20260925120000_inventory_lifecycle/migration.sql ~L225](../../../../prisma/migrations/20260925120000_inventory_lifecycle/migration.sql). User choice "a unique code per light", "no backfill" of the ~19 running installations — [PROJECT_CONTEXT.md "Inventory & device lifecycle (2026-09-25)"](../../../../PROJECT_CONTEXT.md)
- Unit state machine `nextState(status, kind)`: `deploy` only from `in_stock` → `deployed` at site; `mark_faulty` from `in_stock|deployed` → `faulty`, location kept; `return_to_office` from `deployed|faulty` → office, keeps `faulty`; faulty cannot be deployed — [src/lib/inventory.ts L70–100](../../../../src/lib/inventory.ts)
- `balanceAt(movements, locationId)` sums in − out for quantity items — [src/lib/inventory.ts L127](../../../../src/lib/inventory.ts)
- Unit moves (`applyUnitMove`, `refuseUnitMove`, `siteFor(client, societyId)` creates/finds the site, `moveDestination`) shared by back office and field `stock.move` — [src/lib/inventory-move.ts](../../../../src/lib/inventory-move.ts)

### Inferences
- A spare at a society is physically "our stock at the society, not installed". The current model has no status for that: a spare moved to the site via `deploy`/`installFromSlipAs` becomes `deployed` and is indistinguishable from an installed light.
- Options: (a) new `InventoryUnitStatus` value e.g. `spare` (in stock at a site), plus transitions; (b) a separate `StockLocationKind` e.g. `site_spare` per society; (c) a non-serial quantity ledger for spares. (a)/(b) reuse the ledger; (b) needs the least change to readers that filter by `status` but breaks the `societyId @unique` one-site rule unless a separate column.

## 3. Existing stock workflow code (issue → install → return)

### Takeaway
`src/lib/stock-workflow.ts` already implements issue slips into employee custody, install at the slip's society, and return to office with faulty marking — exactly the "take N working, bring back N faulty" physical flow, available on back office and the field phone (`stock.install`/`stock.return`, offline-queued).

### Cited Findings
- `issueStockAs(client, actor, IssueInput)` creates the slip + `issue` movements (FIFO for quantities, codes for serial) — [src/lib/stock-workflow.ts L77](../../../../src/lib/stock-workflow.ts)
- `installFromSlipAs(…{slipId,on,circuitId,lines})` → `moveOffSlip(kind:"deploy")`: unit `locationId=site, status="deployed", circuitId, deployedOn` — [src/lib/stock-workflow.ts L205, L255–340](../../../../src/lib/stock-workflow.ts)
- `returnFromSlipAs(…{toOfficeId, lines, faulty:[{code,reason}]})`: faulty units arrive with an extra `mark_faulty` movement and `status:"faulty"`; but it only returns units **held on the slip** (`heldUnitsOnSlip` reads units issued on that slip still in custody) — [src/lib/stock-workflow.ts L178, L231](../../../../src/lib/stock-workflow.ts)
- Slip closes automatically when nothing held (`closeIfDone`); `slipOutstanding`, `slipState` (on_time/due_soon/overdue/closed), `refuseIssue`, `drawFifo`, `docCode("IS"|"PR")` — [src/lib/stock-plan.ts L156–240](../../../../src/lib/stock-plan.ts)
- `installedAtSite(client, siteId, itemTypeId, tracking)`: serial = units at site with status `deployed|faulty`; quantity = ledger balance — [src/lib/stock-workflow.ts L411](../../../../src/lib/stock-workflow.ts). `setInstalledCountAs` raises via `recordHistoricalBatch` or lowers to `written_off` with a reason — [L424](../../../../src/lib/stock-workflow.ts)
- Loaders: `loadOpenSlips({employeeId?, societyId?})`, `loadPlanning()`, `loadSiteStock(societyId)` (site units `deployed|faulty` + quantity balances), `loadOfficeFree()`, `loadIssueableEmployees()` (active, `manage_survey`) — [src/lib/stock-workflow-loader.ts](../../../../src/lib/stock-workflow-loader.ts)
- Screens: `/admin/inventory/{issue,custody,planning,purchase-requirements,receive,existing,setup,scan,where,units/[code],batches/[id]/labels}` — `src/app/admin/inventory/*`; field `/field/stock` and `/field/stock/[slipId]` — `src/app/field/stock`
- Design doc: custody, planning formula "to buy = required − installed at the society − held by crews − on order − free office stock" — [docs/engineering/17-inventory-lifecycle.md L59–83](../../../../docs/engineering/17-inventory-lifecycle.md)

### Inferences
- The replacement trip maps onto: issue slip (purpose `replacement`) of N working units to the staff member → "install" N at the society (into spare stock, not deployed) → collect N faulty units that are **not on the slip** (they were installed/spares at the site) and return them to office faulty. The return half does not fit `returnFromSlipAs` as written (only slip-held units can be returned). A new "collect faulty from site" move (site → custody/office, `return_to_office` with `mark_faulty`) is needed.
- Faulty lights coming back may be untracked (pre-system lights, no unit code) — see risks.

## 4. Installed-equipment counts per society (double-counting surface)

### Takeaway
Two independent "installed" figures exist: lights from the installation record (billing figure) and non-light items from the site ledger. Lights in the ledger are filtered out of the portal's "By item", but the admin site inventory and stock planning count every unit at the site.

### Cited Findings
- Lights shown to the society come from circuits/installation days, not stock: `installedLightTotals` / `loadSocietyInstalledLights` (full installation + demo lights) — [src/lib/society-lights.ts](../../../../src/lib/society-lights.ts); `lightsByFitting(circuits)` — [src/lib/lights-by-fitting.ts](../../../../src/lib/lights-by-fitting.ts)
- Portal Inventory filters stock items with a `deviceTypeId` out of site stock: `(await loadSiteStock(societyId)).filter((s) => !s.item.deviceTypeId && s.installed > 0)`; `inventoryByCategory` also skips `category === "light"` — [src/app/portal/inventory/page.tsx ~L143](../../../../src/app/portal/inventory/page.tsx); [src/lib/inventory-categories.ts L51](../../../../src/lib/inventory-categories.ts)
- Admin society inventory page ("Other equipment installed", `InstalledStockEditor`) reads `loadSiteStock` — [src/app/admin/societies/[id]/inventory/page.tsx L14–15, L303](../../../../src/app/admin/societies/[id]/inventory/page.tsx)
- Planning's `holdingsByLocationKind` counts units at any location with status `in_stock|deployed|faulty` and subtracts the site holding from the requirement — [src/lib/stock-workflow-loader.ts L26–50, L149](../../../../src/lib/stock-workflow-loader.ts). Deal light requirement = full installation only (`dealLightRequirements`, no spare term) — [src/lib/stock-plan.ts L69](../../../../src/lib/stock-plan.ts)

### Inferences
- If spare lights are put at the site as units (any status), planning will treat them as installation already delivered, reducing the to-buy figure wrongly; and `installedAtSite`/`loadSiteStock` will show them as installed on the admin page. Spares must be excluded (new status/location) or the requirement must include `spareStockCount`.
- A society member replacing a faulty installed light with a spare does NOT change the installed (billed) light count — the population is the same. Spare consumption must not touch `representedLightCount` or installation days.

## 5. Gate pass: document type, filing slots, and the separate CON-18 GatePass

### Takeaway
"Gate pass" already exists twice: (1) a filed `StoredDocument` type `gatePass`, slotted by its printed date-time (`issuedAt`), visible to the society on its Documents page; (2) a structured `GatePass` model for demo commissioning (CON-18) with an itemized list. Neither generates a printable pass; the stored one is an upload of a scan only.

### Cited Findings
- `StoredDocument` (`docType`, `societyId`, `period`, `issuedAt?` "date and time printed on a gate pass", `version`, `contentSha256`, `s3Key`, soft void, `uploadedById → AdminUser`, `releasedToSocietyAt` used only for invoice types) — [prisma/schema.prisma ~L4805](../../../../prisma/schema.prisma)
- Catalog entry `gatePass`: label "Gate pass", accepts pdf/zip(docx)/png/jpeg, 15 MB, `issuedAt: true`, `permission: "manage_pipeline"`, context society, operation "Filed against the society … Not fed into any calculation" — [src/lib/document-catalog.ts L45–48, L200–215](../../../../src/lib/document-catalog.ts). Slot rule (2026-11-21): one document per (society, gatePass, issued_at); same timestamp again = new version; identical bytes refused; future date refused — [PROJECT_CONTEXT.md "A gate pass is filed by its date and time"](../../../../PROJECT_CONTEXT.md); `nextVersion(societyId, docType, period, issuedAt)` — [src/app/admin/documents/actions.ts L216](../../../../src/app/admin/documents/actions.ts)
- Shared filing function `fileStoredDocumentForSociety({societyId, docType, s3Key, fileName, contentType, byteSize, period, actorId, issuedAt})` (hashes the stored object server-side, versions, logs `document.filed`) — [src/app/admin/documents/actions.ts ~L245–315](../../../../src/app/admin/documents/actions.ts)
- AI read-back of an uploaded gate pass (society name + date, mismatch warning): `readGatePassWithRetry`, `gatePassMismatch` — [src/lib/gate-pass-extract.ts](../../../../src/lib/gate-pass-extract.ts)
- S3 key naming `buildDocumentKey`, `DocType` includes `gatePass`, `taskProof` — [src/lib/document-keys.ts L8–40, L112](../../../../src/lib/document-keys.ts)
- Society visibility: `SOCIETY_DOC_TYPES.gatePass = { label: "Gate pass", tone: "neu" }`; `societyDocuments(societyId)` is the single list used by the portal Documents page and the back office (gate pass listed per timestamp, latest version) — [src/lib/society-documents.ts L29–140](../../../../src/lib/society-documents.ts); portal page — [src/app/portal/documents/page.tsx L85](../../../../src/app/portal/documents/page.tsx); admin Records tab links (documents, timeline, installed devices) — [src/app/admin/societies/[id]/records/page.tsx](../../../../src/app/admin/societies/[id]/records/page.tsx)
- Structured `GatePass` model: `circuitId, demoId?, kind GatePassKind{demo_install, demo_install_completion}, status{submitted, provisional, approved, rejected}, itemsJson (itemized equipment list, CON-18), photoUrl, submittedById, approvedById…`; `gatepass_sweep` job flips submitted >30 min to provisional (ADR-006) — [prisma/schema.prisma L194–296](../../../../prisma/schema.prisma)

### Inferences
- A spare-replacement gate pass ("working given N / faulty received N") should be a generated record (own model, or a new `GatePassKind` — but `GatePass.circuitId` is required and its lifecycle is demo approval, so it fits poorly) that, once signed and scanned, files a `StoredDocument` of type `gatePass` with `issuedAt` = the pass's printed time. That makes it appear on the portal Documents page and admin documents with no extra list code.
- `uploadedById` must be an AdminUser — fine (staff uploads). `permission: "manage_pipeline"` on the catalog entry would block a field-only (`manage_survey`) account from filing through the Documents tab; a dedicated action is needed.

## 6. Printable documents: letterhead (HTML) vs pdf-lib

### Takeaway
Two proven patterns: an on-screen letterhead page printed by the browser (one A4 page enforced by `OnePageFit`), and an on-demand pdf-lib PDF from a route handler (inspection report). For a pass that must be downloaded on a phone, printed and signed, the pdf-lib route is the better fit.

### Cited Findings
- `Letterhead({children, multiPage=false})` with `OnePageFit` scaling to one A4 unless `multiPage` with an approved reason — [src/components/letterhead.tsx L26–51](../../../../src/components/letterhead.tsx); used by agreement print, installation certificate, demo/monthly reports, portal inspection — grep of `Letterhead`. One-page rule is a user rule — [CLAUDE.md "Every printed document is ONE A4 page"](../../../../CLAUDE.md)
- pdf-lib kit: `PAGE_W/H`, `M`, colours, `safe()` (WinAnsi; ₹→Rs.), `wrap`, `text`, `drawLogo`, `header`, `newPage`, `ensure`, `footers` — [src/lib/pdf-kit.ts](../../../../src/lib/pdf-kit.ts); `buildInspectionPdf(data)`, `inspectionPdfFileName` — [src/lib/inspection-pdf.ts](../../../../src/lib/inspection-pdf.ts)
- Route `GET /api/inspections/[id]/pdf`: generated on demand, nothing stored; gate = any active admin, or a portal member of that society with `documents` grant (INV-05) — [src/app/api/inspections/[id]/pdf/route.ts](../../../../src/app/api/inspections/[id]/pdf/route.ts)

### Inferences
- A `src/lib/spare-gate-pass-pdf.ts` + `GET /api/spare-gate-pass/[id]/pdf` mirroring the inspection route fits: same auth shape, works from the field app (admin session), and keeps the pass in step with its record. Two signature blocks (FirsThing staff, society representative) like the inspection PDF.

## 7. Download-then-upload-signed two-step

### Takeaway
`InspectionReportSteps` is the exact UX (step 1 download PDF; step 2, offered only after download, upload photo/scan of the signed copy), but it is typed to inspections and stores into one field.

### Cited Findings
- `InspectionReportSteps({inspectionId, downloadHref, signedHref, signedIsPdf, presign, attach, canUpload})`; presign → PUT to S3 → attach; upload offered only after download/"Next"; shared by admin and portal — [src/components/inspection-report-steps.tsx](../../../../src/components/inspection-report-steps.tsx); used at `src/app/admin/inspections/[id]/page.tsx`, `src/app/portal/inspection/[id]/page.tsx`
- Field equivalent: the signed photo is queued as outbox kind `inspection.photo`, tied to the `inspection.file` receipt, key must contain the inspection id — [src/app/api/field/sync/route.ts L157–176](../../../../src/app/api/field/sync/route.ts); presign via `POST /api/field/upload-url` (purposes: inspection default, `installation`, `survey`, `help`; requires `manage_survey`) — [src/app/api/field/upload-url/route.ts](../../../../src/app/api/field/upload-url/route.ts)

### Inferences
- Generalise the component (rename `inspectionId` → `id`, labels as props) or copy it as `SignedDocumentSteps`. On the phone, add an upload-url `purpose: "gate_pass"` and an outbox kind (e.g. `spares.gate_pass_photo`) so a pass signed with no signal still files.

## 8. Tasks (ScheduledEvent) and proof

### Takeaway
Tasks are `ScheduledEvent` rows of kind `task` with a required single assignee, priority, due date, and optional required proof (a file upload before Mark done). "Visible to everyone" today means operations only see everyone's; others see tasks they are assigned or set.

### Cited Findings
- `ScheduledEvent` fields: `kind ScheduleKind`, `title`, `startAt`, `allDay`, `status`, `assigneeId String` (required, despite comment "Null means the team"), `createdById`, `societyId?`, `description`, `priority TaskPriority{low,normal,high}`, `completedAt/ById/completionNote`, `requiresProof`, `proofKey`, `proofFileName`, `proofUploadedAt/ById`, Google Calendar sync columns — [prisma/schema.prisma L838–930, L1044–1060](../../../../prisma/schema.prisma)
- `taskState`, `taskSummary`, `mayActOnTask(actorId, {assigneeId, createdById}, isOps)`, `refuseTask`, `refuseTaskCompletion({requiresProof, proofKey}, proofGiven)`, `dueInstant` — [src/lib/tasks.ts](../../../../src/lib/tasks.ts)
- Actions `createTask`, `getTaskProofUploadUrl`, `completeTask(id, note, proof?)`, `reopenTask`, `cancelTask`, `updateTask` — [src/app/admin/tasks/actions.ts](../../../../src/app/admin/tasks/actions.ts). List scope: `ops ? {} : { OR: [{assigneeId}, {createdById}] }` — [src/app/admin/tasks/page.tsx L27](../../../../src/app/admin/tasks/page.tsx)
- Proof stored under `Documents/{society}/{YYYY-MM}/TaskProof/…` (`taskProof` DocType) — [PROJECT_CONTEXT.md "A task can require proof"](../../../../PROJECT_CONTEXT.md)
- Field Today lists the person's own ScheduledEvents including tasks — [src/app/field/page.tsx L36, L144](../../../../src/app/field/page.tsx). No field outbox kind completes a task or uploads task proof (sync route kinds listed in §10).
- Push on assignment: `notifyTaskAssigned({taskId,toId,byId,previousToId})` — [src/lib/push-notify.ts L101](../../../../src/lib/push-notify.ts)

### Inferences
- "A task visible to everyone, anyone can pick it up" needs either an unassigned/claimable task (schema requires `assigneeId`), a team-pool mechanism, or a dedicated spare-replacement work item shown on a shared list. Requiring proof = the signed gate pass could reuse `requiresProof`, but then the gate pass filing and the task proof would be two copies; better: the task closes when its linked gate pass is filed.

## 9. Notifications, alerts and push

### Takeaway
The admin bell is a derived read model (no notification table) aggregating live rows; adding "spares running low" is one more derived source. Push exists for admins (`sendPush`) and portal members (`sendPortalPush`).

### Cited Findings
- `openNotifications()` merges meter alerts, invoices, dues, inspection overdue, tickets, help, demo replacement follow-ups, showcase; defaulter societies moved to `defaulterNotifications()`; `NOTIFICATION_KIND_LABEL`, `notificationTone`, `notificationActionLabel`, `isAcknowledgeableKind`, `unreadNotificationCount` counts the feed — [src/lib/notifications.ts L41–110, L703–790](../../../../src/lib/notifications.ts)
- Portal feed reads meter/tank alerts, stored documents, tickets — [src/lib/portal-notifications.ts L35–64](../../../../src/lib/portal-notifications.ts)
- `sendPush(adminIds, message)`, `sendPortalPush(profileIds, message)`, `pushConfigured()` — [src/lib/push.ts L46–94](../../../../src/lib/push.ts); message builders `assignmentMessage` (kinds survey/replacement/installation/task), `tankAlertMessage`, etc. — [src/lib/push-messages.ts](../../../../src/lib/push-messages.ts)
- Founders' lateness table for not-on-time items — `src/lib/lateness.ts` (PROJECT_CONTEXT "The founders' 'what is not on time' page").

### Inferences
- Low-spares alert: derived row when working spares at a society ≤ threshold (e.g. 20% of agreed or a fixed number); a stored row is only needed if it must be acknowledged. Push to stock staff at the transition requires remembering it fired (or a `Job` sweep), like meter alerts.

## 10. Portal grants, nav, tickets, and field outbox kinds

### Takeaway
The portal has an `inventory` grant and an "Installed devices" page — the natural home for spares and for recording "we used N spares". Tickets already have `device_replacement` and `pickup` types that overlap conceptually.

### Cited Findings
- `PortalGrant { electricity, water_tanks, documents, inventory, tickets_view, tickets_manage, society_admin, billing }`; office-bearers hold all grants implicitly — [prisma/schema.prisma L103–125](../../../../prisma/schema.prisma); `hasGrant`, `effectiveGrants`, `GRANT_META` — [src/lib/portal-access.ts](../../../../src/lib/portal-access.ts)
- `portalNavEntries(grants, {hasPumpRoom})` and `PORTAL_NAV_ICONS` — [src/app/portal/portal-nav-entries.ts](../../../../src/app/portal/portal-nav-entries.ts); portal Inventory page gated on `inventory` — [src/app/portal/inventory/page.tsx L27](../../../../src/app/portal/inventory/page.tsx)
- `TicketType { complaint, device_replacement /* A FirsThing fitting or sensor that needs swapping out */, pickup /* Removed or spare material waiting to be collected */, enquiry }`; `Ticket` (society, raisedBy Profile, status open/in_progress/resolved, resolutionNote required, assignedToId) — [prisma/schema.prisma L4713–4780](../../../../prisma/schema.prisma); raised at `src/app/portal/support/*`, desk `src/app/admin/tickets/page.tsx`
- `DemoReplacementFollowUp` (remaining lights a society agreed to finish; portal can complete it; notification kind `replacement_followup_open`) — [prisma/schema.prisma ~L1596](../../../../prisma/schema.prisma)
- `InspectionFinding.actionReplace Boolean` ("Action-replace" column of the paper checklist) — [prisma/schema.prisma ~L5029](../../../../prisma/schema.prisma)
- Field outbox kinds handled by `/api/field/sync`: `inspection.file`, `inspection.photo`, `stock.move`, `stock.install`, `stock.return`, `installation.blocker`, `help.report`, `help.reply`, `demo.meter`, `demo.replacement`, `installation.day`, `installation.certificate`, `survey.*` — [src/app/api/field/sync/route.ts L70–176, L522–539](../../../../src/app/api/field/sync/route.ts); idempotency via `FieldSyncReceipt`.

### Inferences
- Portal action "We replaced N faulty lights with spares" belongs on the Installed devices page (inventory grant), probably gated to `tickets_manage` or office-bearer for writes (the inventory grant is read-only today).
- A `pickup` ticket is the closest existing object to "faulty waiting collection"; the new feature could either raise one automatically or supersede it for lights. Inspection findings with `actionReplace` are an independent signal of faulty lights that could prefill/cross-check.

## Gap list (what is new)

1. **Spare stock state per society.** No status/location for "our light, at the society, not installed". Need: new unit status (e.g. `spare_on_site`) or location kind, plus faulty-awaiting-collection at site (existing `faulty` status at the site location could serve, if `mark_faulty` from `deployed` is used).
2. **Target count source.** Resolve per society from `ContractTermVersion.spareStockCount` (latest version per active contract, summed across lighting deals) — new loader; optional per-society override/threshold field.
3. **Portal "used N spares" record.** New model (e.g. `SpareUseReport`: societyId, count, usedOn, reportedByProfileId, note, optional circuit/location, collectedByGatePassId?) + portal action + form on Installed devices; refusals: count ≤ working spares on hand, not future.
4. **Balance computation.** `workingSpares = spares delivered − used`; `faultyAwaiting = used − faulty collected`. If spares are serial units, member reports a count, not codes — reconciliation picks units FIFO on the staff visit.
5. **Low-stock alert.** Derived notification kind (e.g. `spares_low`) in `openNotifications`, label/tone/action in `NOTIFICATION_KIND_LABEL` etc.; push at the threshold crossing (needs a fired-marker or job).
6. **Shared task.** Claimable/unassigned task or team pool (ScheduledEvent requires assigneeId); link task ↔ replenishment run; close on gate pass filed.
7. **Replenishment move.** Issue slip purpose `spare_on_site`/`replacement` exists, but install-as-spare (not `deployed`) and "collect faulty from site" (site → custody → office as `faulty`) need new stock-workflow functions + field outbox kinds.
8. **Gate pass generation.** New record (e.g. `SpareGatePass`: code GP-YYMM-nnn, society, staff, working given, faulty received, unit codes if any, issuedAt, signedDocumentId → StoredDocument) + pdf-lib builder + `/api/.../pdf` route.
9. **Signed upload.** Generalised two-step component; back-office action calling `fileStoredDocumentForSociety(docType "gatePass", issuedAt)`; field upload-url purpose + outbox kind.
10. **History per society.** Timeline of deliveries, uses, collections, gate passes — likely a new card on society Records/Service tab and portal Installed devices.

## Risks

- **Double counting installed lights.** `deployed` spares would be counted by `installedAtSite`, `loadSiteStock` (admin "Other equipment installed" — though light items may be filtered there too, the admin editor shows all items) and stock planning (`holdingsByLocationKind` subtracts all site units from the deal requirement). Portal "By item" filters lights out, so it is safe. Billing (`representedLightCount`, installation days) must not move when spares are consumed.
- **Planning.** Deal requirement excludes spares; either include `spareStockCount` in required, or exclude spare-status units from site holdings — otherwise PRs are under-ordered or over-ordered.
- **Serial vs quantity.** Lights are serial items; members cannot report codes, and faulty pre-system lights collected have no unit code. Either track spares as quantity, or record faulty pickups for untracked lights as a counted, unit-less "faulty returned" movement (an `adjust`-style row) — the existing ledger allows quantity movements only for non-serial item types (`moveOffSlip` branches on `tracking`).
- **No backfill.** Most societies have no site stock records; initial spare balances would need a "set spares on hand" entry (like `setInstalledCountAs`).
- **Permission mismatch.** Catalog `gatePass` filing needs `manage_pipeline`; field staff have `manage_survey`. Tasks list scope hides others' tasks from non-ops.
- **Two "gate pass" concepts.** CON-18 `GatePass` model (demo commissioning, approval sweep) vs filed `gatePass` documents — naming must keep them distinct.
- **Ticket overlap.** `device_replacement`/`pickup` tickets may be raised for the same event; decide whether the new flow raises/closes a ticket or replaces those types for lights.

## Gaps (this survey)
- Did not read `src/app/admin/inventory/issue/issue-form.tsx` or field stock screens in full; did not check `src/lib/lateness.ts` thresholds for a slip-overdue row.
- Did not verify whether the admin "Other equipment installed" editor filters light item types (portal does).
