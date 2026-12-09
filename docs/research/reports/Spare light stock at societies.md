# Run society spares as consignment stock

FirsThing should treat the spare lights at each society as **consignment stock: lights that FirsThing still owns, held at the customer's site**. Every major field-service and ERP product models this the same way, and SAP's customer-consignment cycle fits it almost exactly: a top-up moves working lights to the society, the society's portal report of a swap consumes them, and the team's collection brings the faulty ones back. The counts are never typed in. They are derived from an append-only ledger.

Most of the parts already exist in the codebase:
- the agreed spare count per deal (`spareStockCount`);
- a stock ledger with a `site` location per society and `employee` custody;
- issue slips with a `spare_on_site` purpose;
- tasks with required proof;
- the pdf-lib PDF route and the download-then-upload-signed screen built for inspections;
- a filed `gatePass` document type the portal already lists.

Three things are missing:
1. **A state for "our light, at the society, not installed".** Today any light moved to a site becomes `deployed` and is counted as installed, which would corrupt stock planning.
2. **A record of the society's own swap report.**
3. **A generated two-table pass.** It would list the working lights given and the faulty lights received, and once the society signs it, it would be filed as the existing gate-pass document.

On the legal side, a gate pass is not a statutory document in India. Because FirsThing keeps title to the lights and charges nothing per exchange, the movement is "transportation for reasons other than supply" under CGST Rule 55(1)(c). That calls for a **delivery challan** carrying no tax lines. FirsThing should therefore print one numbered "Delivery Challan cum Gate Pass" per visit and keep it for at least 72 months. Before it ships, a CA must confirm three things: that the agreements keep title with FirsThing, whether the return leg needs its own challan number, and whether spare stock held in Delhi or Haryana creates a place-of-business question.

## The industry already solved this: one ledger, a location per customer, and an expected return per swap

FirsThing's case maps onto a pattern the major field-service products share: the customer site is just another inventory location, stock is held per location and item, and an append-only transaction log records each movement. In Salesforce Field Service:
- **Product Items** are the stock of one product at one location;
- customer sites link to accounts through Associated Location records;
- **Product Item Transactions** of type Replenished, Consumed or Adjusted are generated automatically rather than edited by hand.

([Salesforce](https://developer.salesforce.com/docs/atlas.en-us.field_service_dev.meta/field_service_dev/sforce_api_objects_productitemtransaction.htm))

SAP's customer consignment is the cleanest analogue. It has three movements:
- **fill-up** moves quantity into the customer's special stock, and the total valuated stock does not change;
- **issue** records that the customer used goods; it is the only billed step, because ownership changes there;
- **pick-up** returns goods to the plant.

SAP keeps **a separate stock level per customer** ([SAP Help](https://help.sap.com/saphelp_46c/helpdata/en/8a/1a20924e4211d182be0000e829fbfe/content.htm)). FirsThing's version needs no billing at all: title never moves, so a swap is a consumption event and a collection is only a change of location.

The closest real-world service is HPE's Spares Management Service. HPE ships spares to the customer, and **they remain HPE's property**. The customer provides a secure stocking location and records the transactions, and HPE replenishes whatever was consumed for a break-fix ([HPE](https://www.hpe.com/au/en/collaterals/collateral.a50006524enw.html)). That is FirsThing's arrangement point for point, with the society's committee standing in for the customer's storeroom.

FirsThing's flow has one twist that SAP's basic cycle lacks: each swap creates an **obligation to collect one faulty unit**. Advance-exchange workflows handle this. Oracle Depot Repair ships the replacement first and creates a **return line** for the defective unit ([Oracle](https://docs.oracle.com/cd/E26401_01/doc.122/e48965/T231848T344627.htm)). ServiceMax pairs a product request for the replacement with a return order for the defective, and then confirms receipt of the defective before restocking ([ServiceMax](https://support.ptc.com/help/servicemax_asset360/en/articles/asset-360/advanced-exchange.html)). Dynamics 365 keeps **the quantity authorised to come back separate from the quantity actually received**, so a partial return stays open. Each returned item then gets a processing action: return to warehouse, return to vendor, or change ownership ([Microsoft Learn](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)). FirsThing should copy that split. "Faulty awaiting collection" is the expected-return balance, and a visit that collects 23 of 25 leaves 2 open rather than quietly closing the obligation.

Replenishment practice is just as settled. Stock is controlled per item per location by **min/max (par)** levels. The minimum is expected usage during the replenishment lead time plus safety stock ([RS Components](https://uk.rs-online.com/web/content/discovery/ideas-and-advice/how-to-implement-vmi-programme)), and Oracle's vendor-managed inventory (VMI) also offers a min-max *days* variant ([Oracle](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/26a/faucc/minimum-and-maximum-inventory-thresholds.html)). Slow-moving parts usually warrant reorder points of **0–4 units** ([IAENG](https://www.iaeng.org/publication/WCE2011/WCE2011_pp139-143.pdf)). Their demand is classically modelled as Poisson, with failures across an installed base of m units arriving at a rate of m·λ ([Erasmus](https://repub.eur.nl/pub/14454/EI2009-02.pdf)).

**No source gives an industry-default alert percentage.** FirsThing's policy should therefore be one-for-one replenishment back up to the agreed par, with its own trigger. A simple, explainable default is to alert at 50% of par and treat 20% as urgent, which is a design choice rather than a sourced standard. Once real failure history exists, the trigger should move to a lead-time-demand formula. A second trigger should fire on faulty units piling up, by count or by age.

## Self-reporting stays honest only if every visit is a count

A society reporting its own swaps is the weak point of this design, and the industry's answer is to reconcile at the next physical count. Oracle's rules for consigned stock are directly usable:
- a **negative count adjustment is treated as consumption**, not as a correction of history;
- a **positive adjustment can never push consigned quantity above the total ever received**.

([Oracle](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/25d/famml/cycle-counts-and-consigned-inventory.html))

Salesforce posts discrepancies as Adjusted transactions rather than overwriting the stored quantity ([Salesforce](https://developer.salesforce.com/docs/atlas.en-us.field_service_dev.meta/field_service_dev/sforce_api_objects_productitemtransaction.htm)). Consignment guidance recommends reporting variances back by item and cause code (damage, shrink, mis-pick), and treating recurring variances and ageing exceptions as signs of a control gap ([Cleverence](https://www.cleverence.com/amp/articles/for-business/consignment-inventory-problems-4821/)).

With roughly 50 lights at each society, counting everything at every visit costs almost nothing. Three numbers then have to reconcile: the swaps reported (R), the faulty units found (F) and the working spares found (G). The discrepancy classes deserve their own reason codes:
- **faulty missing:** R = 25 but F = 23;
- **unreported swap:** G is below the book figure while F matches the gap;
- **over-reporting:** F is below R and G is above the book.

The technician's count is the authoritative physical figure, and the difference posts as an adjustment visible to both sides. FirsThing already prints a QR code on every light, so scanning each faulty unit as it is collected is the strongest control against gaming. It stays optional for pre-system lights that carry no code.

## A gate pass is a society rule; the delivery challan is the legal document

No law or standard sets a gate-pass format in India. Returnable and non-returnable gate passes (RGP and NRGP) are internal controls, as the samples show: [IIT Delhi's form](https://sps.iitd.ac.in/Forms/Gate_Pass.pdf) has returnable and non-returnable columns, and [BSPTCL's ERP](https://www.bsptcl.in/ERP/MM/Gate_pass_Returnable.pdf) prints separate returnable and non-returnable forms. Society gate control is a matter for the RWA's own security rules ([NoBrokerHood](https://www.nobrokerhood.com/blog/can-society-stop-delivery/)). No written gate SOP from any NCR society was found, so a sample from a client society's facility manager is worth getting before the format is fixed.

GST is what actually governs the movement. CGST Rule 55(1)(c) allows a **delivery challan instead of an invoice for "transportation of goods for reasons other than by way of supply"**. The challan must carry:
- a serial number of up to 16 characters, and the date;
- the consignor's name, address and GSTIN, and the consignee's details;
- the HSN code and description;
- the quantity and taxable value;
- the place of supply for an inter-State movement;
- a signature.

Tax rate and amount are required **only where the transport is for supply** ([GSTZen](https://gstzen.in/a/transportation-of-goods-without-issue-of-invoice-cgst-rule-55.html)). The official CBIC page could not be fetched, so this wording comes from secondary reproductions, which agree with one another.

Circular 195/07/2023 says that free warranty replacement attracts **no further GST** and needs no reversal of input tax credit ([GST Council](https://gstcouncil.gov.in/sites/default/files/2024-06/circular-cgst-195.pdf)). It is only an analogy for FirsThing, which never sold the lights. FirsThing's legal footing is ownership, so both legs need a challan with FirsThing as consignor:
- the working lights going from store to site;
- the faulty lights coming back from site to store, at a nominal value.

Rule 55(3) ties challan movements to the e-way bill rules. Any movement of goods **worth over ₹50,000**, even one that is not a supply, needs an e-way bill ([GST Council flyer](https://gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/51_GST_Flyer_Chapter18.pdf)). The reported thresholds are ₹50,000 within UP, ₹1 lakh within Delhi, and ₹50,000 between States ([ClearTax](https://cleartax.in/s/state-wise-threshold-limits-e-way-bills)). A routine exchange of a few lights is far below that. A large top-up from Noida into Delhi or Gurugram could cross it, so the app should warn when a pass's declared value exceeds ₹50,000.

No rule forbids putting the gate-pass fields and signatures on the challan itself. FirsThing should therefore issue one document per visit:

| Block | Contents |
|---|---|
| Header | "Delivery Challan cum Gate Pass — Not a supply: FirsThing-owned equipment", serial (e.g. `FT/DC/2627/00123`), date and time, ORIGINAL / DUPLICATE / TRIPLICATE marking |
| Parties | FirsThing name, Noida address, GSTIN; society name, address, GSTIN if any; destination State |
| Basis | Rule 55(1)(c): replacement of faulty FirsThing-owned LED fittings; "No tax charged" |
| Table A | Working lights given: HSN, description, wattage, quantity, unit codes, value, marked "remain property of FirsThing" |
| Table B | Faulty lights received: same columns, nominal value |
| Movement | Vehicle number, carrying staff name and phone |
| Sign-off | FirsThing issued/authorised by; society guard or facility manager name, signature, date-time, stamp |

Records must be kept for **at least 72 months from the due date of that year's annual return**, and longer while any proceeding is pending. They may be kept electronically, with a backup, and must be producible on demand ([TaxGuru](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html)). Rule 56(15), however, says electronic records "shall be authenticated by means of a digital signature" ([CBIC Rule 56](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter7/rule56_v1.00.html)). Whether a plain scan plus an audit trail satisfies that is unsettled. The safe posture is to keep the app's own generated challan as the primary record and the signed scan as evidence of the society's acknowledgement, to hash the scan, and never to hard-delete either.

Rule 56(5)(c) also requires the complete address of every premises where goods are stored. That is an argument for a per-society spare register in its own right. Whether a small spare stock in a customer's custody in another State counts as a place of business needing declaration or registration is unsettled, as the [AAR commentary](https://www.taxmann.com/post/blog/gst-registration-required-in-site-state-for-fixed-establishment-aar/) shows, and needs the CA.

## Two thirds of the system is already in the repository

The codebase survey found more to reuse than to build. The comparison below lists each piece and the change it needs.

| Need | Already exists | Change needed |
|---|---|---|
| Agreed spare count | `Offer.spareStockCount`, `ContractTermVersion.spareStockCount`, AI agreement reader extracts it ([schema](../../../prisma/schema.prisma)) | Read it as the par level; nothing reads it today; one integer per deal, not split by fitting |
| Stock at the society | `StockLocation` kind `site` (one per society), `employee` custody, append-only `StockMovement` ([inventory.ts](../../../src/lib/inventory.ts)) | New unit status for a spare held on site |
| Taking lights out | `issueStockAs`, `IssuePurpose.spare_on_site` / `replacement` ([stock-workflow.ts](../../../src/lib/stock-workflow.ts)) | Purpose is only a label; "install as spare" must not set `deployed` |
| Bringing faulty back | `returnFromSlipAs` with faulty marking | Only returns units *held on the slip*; need "collect faulty from site" |
| Society report | Portal `inventory` grant, Installed devices page, `pickup` / `device_replacement` ticket types | New swap-report record and portal action |
| Shared task | `ScheduledEvent` kind `task`, `requiresProof`, push on assignment ([tasks.ts](../../../src/lib/tasks.ts)) | `assigneeId` is required; non-ops see only their own tasks |
| Alert | Derived notification feed `openNotifications()` ([notifications.ts](../../../src/lib/notifications.ts)), `sendPush` | One new derived kind |
| Printable pass | pdf-lib kit and `GET /api/inspections/[id]/pdf` ([inspection-pdf.ts](../../../src/lib/inspection-pdf.ts)) | New builder and route, same auth shape |
| Download, sign, upload | `InspectionReportSteps`; field outbox `inspection.photo` ([component](../../../src/components/inspection-report-steps.tsx)) | Generalise; add field upload purpose and outbox kind |
| Downloadable under documents | `StoredDocument` type `gatePass` slotted by `issuedAt`, listed by `societyDocuments()` on portal and back office ([society-documents.ts](../../../src/lib/society-documents.ts)) | File the signed scan through `fileStoredDocumentForSociety` |

The risks sit where the new state meets the existing counts. The first is **double counting**. A spare moved to the site with today's `deploy` becomes `deployed`, and `installedAtSite`, `loadSiteStock` (the admin "Other equipment installed" editor) and planning's `holdingsByLocationKind` all count site units in `deployed` or `faulty` status. Planning would then treat spares as installation already delivered and under-order. The portal is safe, because its "By item" view filters out lights. A swap must also never touch billing: replacing a faulty installed light with a spare leaves the population the same, so `representedLightCount` and installation days stay as they are.

The second is **serial versus count**. Lights are serial items, but a committee member reports a number, not codes, and the faulty lights from the 19 pre-system installations carry no code. So the swap report must be a count, the visit must pick units FIFO, and an uncoded faulty light needs a counted, unit-less "faulty received" movement.

Three smaller risks remain:
- **Permissions.** The catalog's `gatePass` filing requires `manage_pipeline`, which field staff (`manage_survey`) lack, so filing needs its own action.
- **Naming.** The CON-18 `GatePass` model for demo commissioning, with its own approval sweep, is a different object and must stay distinct; its required `circuitId` and lifecycle are wrong for this.
- **Starting balances.** Most societies have no site stock records, so opening balances need a "set spares on hand" entry like `setInstalledCountAs`.

## Recommended design

Build it as a consignment loop in five pieces, each reusing an existing mechanism.

**1. Stock state.** Add an `InventoryUnitStatus` value `spare_on_site`. Add a matching transition, so that a unit installed off a slip with purpose `spare_on_site` lands at the society's `site` location as `spare_on_site` rather than `deployed`. Then exclude that status from `installedAtSite`, `loadSiteStock` and planning's site holdings, and add the society's par into planning's requirement so spares are bought.

Uncoded lights need a parallel per-society quantity balance, which keeps the ledger as the single source. The par level is the summed `spareStockCount` from each active lighting contract's term version in force, with an optional per-society override. The two working figures are derived:
- **working spares = delivered − swapped − adjustments**;
- **faulty awaiting collection = swapped − collected**.

**2. Society report.** Add a `SpareSwapReport` record (society, count, used-on date, reporting profile, note, optional location), filed from the portal's Installed devices page. Writing should need the office-bearer or `tickets_manage`. The server refuses a count above the working spares on hand and any future date. A report moves units from `spare_on_site` to `faulty` at the same site, FIFO, so the faulty lights awaiting collection appear immediately. The page also shows par, spares available, faulty awaiting collection with the oldest date, the next visit, and the history.

**3. Alert and task.** Add a derived notification kind, `spares_low`, raised when working spares fall to the threshold or faulty units pass a count or age. Push at the moment the threshold is crossed, using a fired-marker like meter alerts so it sends once. The same act creates a `ScheduledEvent` task: "Bring N working, collect M faulty", where N = par − working spares and M = faulty pending.

"Visible to everyone" means relaxing the required assignee to allow an unassigned team task that anyone with field access can claim, and listing such tasks for all field users. The task does not use a separate proof upload. It closes automatically when its gate pass is filed, so the signed pass is not stored twice.

**4. Visit and pass.** The crew takes an issue slip (purpose `spare_on_site`) for N lights. On site the phone records three things, all as outbox kinds that work with no signal:
- the count (G and F, with reason-coded variances posted as adjustments);
- "delivered as spares" against the slip;
- "collected faulty", a new site → custody → office move marked faulty, which allows uncoded units.

Delivered and collected quantities are recorded separately, so a short visit leaves the remainder open on the task.

The pass is a new `SpareGatePass` record. It carries a challan serial in the `FT/DC/…` series, society, staff, both tables, the declared value with the ₹50,000 warning, `issuedAt`, and `signedDocumentId`. A pdf-lib builder and an `/api/spare-gate-pass/[id]/pdf` route serve it on one A4 page with two signature blocks and the triplicate marking.

**5. Signature and history.** The generalised download-then-upload component is used on the back office and the field app, the field side adding an upload purpose `gate_pass` and an outbox kind. It files the scan as a `StoredDocument` of type `gatePass`, with `issuedAt` set to the pass's printed time, through a dedicated action open to field staff. The portal Documents page and the society's Records tab then list it with no new list code.

A per-society "Spares" history card shows every top-up, swap report, collection, adjustment and signed pass, each with who did it and when. It goes on both the admin Service or Records tab and the portal's Installed devices page.

## Conclusion

The decision that matters most is not the gate pass but the stock state. If spares are allowed to share `deployed` with installed lights, three screens, stock planning and possibly billing start telling different stories. A single `spare_on_site` status, with consumption as an event and every visit as a count, keeps the ledger honest at the cost of one migration.

The paperwork question turns out to be a GST question rather than a security-desk one. Because the agreements keep ownership with FirsThing, the pass FirsThing prints is really a delivery challan. Designing it as one from day one (numbered series, no tax lines, triplicate, 72-month retention) costs nothing extra, and avoids retrofitting a register later. Until a CA confirms title, the return-leg numbering and the out-of-State stock question, the format should be treated as provisional, and a client society's own gate SOP should be collected before the layout is fixed.
