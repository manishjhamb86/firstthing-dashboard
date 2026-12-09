# Site spares practice: stock kept at the customer's site, swapped by the customer, topped up by the vendor

Scope: how FSM/ERP products and spares-management practice model a small vendor-owned spares stock at a customer site, customer-reported consumption, good-out/faulty-back exchange, replenishment triggers, reconciliation, and what a customer portal shows. Research date 2026-12-08. Several primary vendor pages (Salesforce developer docs, HPE collateral) refused automated fetches (403 / timeout); where so, the claim rests on the search-result excerpt of that page and is marked "(excerpt)".

## 1. How FSM / ERP products model stock at a customer location, customer-reported consumption, and advance exchange

### Takeaway
Every major product models this the same way: a stock **location** (the customer site is just another inventory location, flagged separately from the vendor's warehouses), a **per-location, per-item on-hand quantity**, and an **append-only transaction ledger** (fill-up / consume / adjust / pick-up). Exchanges are modelled as two linked lines — an outbound replacement and an expected inbound return (RMA / return order) — with the return tracked until received and then routed (back to stock, to the supplier, or scrap).

### Cited Findings
**Salesforce Field Service**
- Inventory starts with **Product Items**: the stock of one product at one location; the same product at two locations is two product items. — [Salesforce Field Service Inventory Management Data Model](https://developer.salesforce.com/docs/atlas.en-us.field_service_dev.meta/field_service_dev/fsl_dev_soap_inventory.htm) (excerpt)
- Product items can only live at **Locations** flagged "Inventory Location". Customer sites are tied to accounts via **Associated Location** records (lookup to account + location). — same source (excerpt)
- **Product Transfers** (and Shipments) move stock between inventory locations; **Product Item Transactions** are auto-generated to record when stock is replenished, consumed or adjusted. — same source (excerpt)
- ProductItemTransaction `TransactionType` picklist: **Replenished** (stock placed at a location; also created when a product item is created), **Consumed** (a part added to Products Consumed on a work order), **Adjusted** (quantity-on-hand edited for discrepancies, or a consumed record changed / transfer deleted); older versions also had **Transferred**. — [ProductItemTransaction object reference](https://developer.salesforce.com/docs/atlas.en-us.field_service_dev.meta/field_service_dev/sforce_api_objects_productitemtransaction.htm) (excerpt)
- ReturnOrderLineItem.ProductItemId = "the product item representing the location of the product at the start of the return"; a destination location (e.g. warehouse) is where items are returned to. — [ReturnOrderLineItem reference](https://developer.salesforce.com/docs/industries/mfg-api-devguide/guide/sforce-api-objects-returnorderlineitem.html) (excerpt)
- ProductRequestLineItem has `QuantityRequested` and a status picklist (Draft, Submitted, Received…); no documented received-quantity field on ShipmentItem was found. — [ProductRequestLineItem](https://developer.salesforce.com/docs/industries/mfg-api-devguide/guide/sforce-api-objects-productrequestlineitem.html), [ShipmentItem](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/api/sforce_api_objects_shipmentitem.htm) (excerpts)

**SAP SD customer consignment (special stock "W")** — the cleanest model of vendor-owned stock at a customer
- Three order types: **Consignment fill-up** (KB) moves quantity from vendor's unrestricted stock to the customer's special stock — total valuated stock unchanged; **Consignment issue** (KE) records that the customer withdrew goods for use — the only billed step, because ownership changes here; **Consignment pick-up** (KA) returns unneeded goods from customer special stock to the plant's normal stock. (A fourth, consignment return KR, exists in SAP for goods the customer returns after issue.) — [SAP Help: Consignment Stock Handling](https://help.sap.com/saphelp_46c/helpdata/en/8a/1a20924e4211d182be0000e829fbfe/content.htm)
- Consignment stock is recorded separately from other stock, with **a separate stock level per customer**. — same source
- SAP service scenario: a consignment stock is created for a service visit; after completion confirmation and consumption posting, unneeded parts are sent back and only parts actually used are charged. — [SAP Help (service consignment)](https://help.sap.com/saphelp_erp60_sp/helpdata/en/a6/bbba53422bb54ce10000000a174cb4/content.htm) (excerpt)

**Microsoft Dynamics 365 Field Service — returns**
- Returns = **RMA** (with optional substatus: exchange, repair, retire, upgrade) → **RMA products** each with a **Processing Action**: *Create RTV* (send to supplier/manufacturer, vendor named), *Return to warehouse* (warehouse named), *Change Asset Ownership*. → **RMA receipt** with received **quantity** per RMA product; for a warehouse return the system auto-creates an inventory journal that increases on-hand by the received quantity. RTV status is updated as approved → shipped → received. Optional credit to customer. Page updated 2026-07-10. — [Microsoft Learn: Process a return (RMA and RTV)](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)
- Note the separation of *what was authorised to come back* (RMA product quantity) from *what actually arrived* (RMA receipt product quantity) — this is the standard way to represent partial returns.

**Advance exchange (good out first, faulty back later)**
- Oracle Depot Repair: a service order with type **Advance Exchange** ships the exchange item before the defective item is received back; a **return line** for the defective unit is created automatically or booked manually. Standard exchange is the reverse order (ship after the defective arrives). — [Oracle Depot Repair Business Scenarios](https://docs.oracle.com/cd/E26401_01/doc.122/e48965/T231848T344627.htm) (excerpt)
- Repaired defectives replenish the buffer inventory supporting the advance-exchange program. — same source (excerpt)
- ServiceMax (PTC) Asset 360 Advanced Exchange: create AE from a service request → create a **return order** with return items for the defective → create a **product request** for the replacement → submit both → repair center ships replacement → repair center **confirms receipt of the defective**, back office updates the asset's status and location → depot work order → repair → **restock as repaired item**. The page lists no status values. — [ServiceMax: Advanced Exchange](https://support.ptc.com/help/servicemax_asset360/en/articles/asset-360/advanced-exchange.html)
- ServiceMax parts request lines carry a **received quantity** field (supports partial receipt). — [ServiceMax parts request line fields](https://support.ptc.com/help/servicemaxcore/en/articles/core/parts-request-line-fields.html) (excerpt)

**Vendor-owned spares held at the customer (closest analogue to FirsThing)**
- HPE Complete Care **Spares Management Service**: HPE ships the initial spares inventory to the customer, it is placed and scanned into an on-site management solution, and **all of it remains HPE's property**; the customer provides a secure stocking location and **records transactions**; HPE replenishes spares once consumed for a break-fix event or scheduled maintenance under the support contract. — [HPE Spares Management Service](https://www.hpe.com/au/en/collaterals/collateral.a50006524enw.html) (excerpt; page timed out on fetch)
- Infor LN supports engineers using customer-owned spares issued from a customer-owned warehouse in service orders. — [Infor LN release note](https://docs.infor.com/ln/10.8/en-us/release_notes/rtw1662031189026.html) (excerpt)

**Zoho FSM**
- Zoho models a customer-owned unit as an **Asset** (a part instance sold to and owned by the customer, linked to one contact and one company at a time); parts used are work-order line items; **Equipment** = the vendor's own tools/vehicles. No documented model for vendor-owned stock at a customer site was found. — [Zoho FSM: What is an Asset](https://help.zoho.com/portal/en/kb/fsm/faqs/asset-management/articles/what-is-an-asset-in-zoho-fsm)

### Inferences
- FirsThing's case is SAP's consignment cycle almost exactly, minus billing: **fill-up** (team delivers spares to the society), **issue** (society swaps one in — reported in the portal), **pick-up/return** (team collects faulty units). The extra twist is that each "issue" creates an obligation to collect one faulty unit — i.e. each consumption spawns an expected return line, as in advance exchange.
- Recommended model to copy: the society is an inventory location (FirsThing already has `StockLocation` per society); one ledger with kinds `fill_up`, `customer_swap` (consume good, create pending-faulty), `collect_faulty`, `adjust` (with reason); derived counts: **good on hand**, **faulty awaiting collection**, **par level**. Never store the counts as editable numbers — derive from the ledger (Salesforce/SAP both do this).
- Ownership stays FirsThing's throughout (HPE pattern); so a faulty unit collected is just a location change, and a lost unit is an adjustment, not a sale.

### Gaps
- Salesforce pages refused fetch; field-level detail for ReturnOrder statuses and whether return lines write ProductItemTransactions is unconfirmed.
- Oracle Service Logistics "Exchange Parts" page content was not retrievable (redirected to a landing page).
- No documentation found for IFS, Fieldpoint or simPRO consignment/customer-site stock specifically.

## 2. Reorder point / replenishment trigger for site spares

### Takeaway
The near-universal mechanism is **min/max (par) per item per location**: when on-hand falls to the min, replenish up to the max. Min is set from expected usage during the replenishment lead time plus safety stock; days-of-cover variants exist. There is **no published industry default**; for slow-moving spares, recommended reorder points are small numbers set per item. Failure-rate (installed base × failure rate × lead time, Poisson) is the principled way to size it.

### Cited Findings
- Min = average daily demand × delivery lead time + safety stock; Max = Min + average demand × review period. — [RS Components: How to implement a VMI programme (11 Jun 2026)](https://uk.rs-online.com/web/content/discovery/ideas-and-advice/how-to-implement-vmi-programme) (excerpt)
- Oracle supplier VMI replenishment methods: **Min-Max Quantities, Min-Max Days, Min Qty + Fixed Order Qty, Min Days + Fixed Order Qty**; whether the enterprise or the supplier owns the thresholds is set on the VMI relationship, and supplier-owned thresholds are maintained in the Supplier Portal. — [Oracle: Minimum and Maximum Inventory Thresholds](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/26a/faucc/minimum-and-maximum-inventory-thresholds.html), [Oracle: VMI components](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/24c/faucc/vendor-managed-inventory-components.html) (excerpts)
- Infor LN days-of-supply example: 10-day setting with factors 0.9/1.5 → 9 to 15 days of cover, counted in calendar days. — [Infor LN: Planning based on number of days supply](https://docs.infor.com/ln/2022.x/en-us/lnolh/cpordplanug/cpom000480.html) (excerpt)
- Illustrative (vendor blog, not a standard): Min = 3 days' demand, Max = 10 days, recalculated monthly on rolling averages. — [Ivalua: Vendor managed inventory](https://www.ivalua.com/blog/vendor-managed-inventory/) (excerpt)
- Odoo reordering rules: min/max per product per location triggers a replenishment order when forecast stock drops below min. — [Odoo 18: Reordering rules](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory/warehouses_storage/replenishment/reordering_rules.html) (search listing only)
- Spare parts are commonly controlled by independent min-max policies; min-max parameters must be evaluated **per item**, not set once for a portfolio. — [Erasmus EI2011-24](https://repub.eur.nl/pub/25605/EI2011-24.pdf) (excerpt)
- Suitable reorder points for slow-moving components are in the **0–4 range**. — [IAENG WCE2011 pp139-143](https://www.iaeng.org/publication/WCE2011/WCE2011_pp139-143.pdf) (excerpt)
- Starting point for spares is defining the required service level; example "99% for critical spares" (an example, not a standard). — [Module 6 Spares (Scribd)](https://www.scribd.com/document/667761922/Module-6-Spares) (excerpt; low-authority host)
- Slow-moving parts: Poisson demand is the classic working assumption (non-seasonal, longer replenishment). — [Inventory Management of Slow-Moving Parts, Operations Research](https://pubsonline.informs.org/doi/fpi/10.1287/opre.4.5.572) (excerpt)
- Failures across a population of m units follow a Poisson process with mean m·λ. — [reliability text on Scribd](https://www.scribd.com/document/411442467/louit10) (excerpt)
- Installed base plus failure behaviour gives a forecast of demand during the upcoming lead time, used with a base-stock policy. — [Erasmus EI2009-02](https://repub.eur.nl/pub/14454/EI2009-02.pdf) (excerpt)
- Fluke Reliability: Min/reorder point = expected usage during lead time + safety stock; z ≈ 1.64 (95%), 2.3 (99%); safety stock for unpredictable usage ≈ K·√D (D = usage during lead time). — [Fluke: rarely used parts](https://images.info.fluke.com/Web/FlukeFDS/%7B8287b879-694f-4e68-ad16-41612c5bd351%7D_bpw_20210721_james-kovasevic_rarely-used-parts.pdf) (excerpt)
- HPE replenishes on-site spares "once consumed for a break-fix event" — i.e. replace-what-was-used (base-stock / one-for-one). — [HPE Spares Management Service](https://www.hpe.com/au/en/collaterals/collateral.a50006524enw.html) (excerpt)

### Inferences
- For FirsThing the natural policy is **base-stock (one-for-one) with a par level**: the agreed spare count (e.g. 50) is the target; each reported swap creates a "replace 1, collect 1" obligation. The question is only *when* to send the team, which is a min/trigger.
- A defensible default trigger, combining the sources: alert when **good on hand ≤ max(fixed floor, expected failures during the visit lead time + safety)**. With installed lights N, failure rate λ per light per day and visit lead time L days, expected demand D = N·λ·L; trigger at D + z·√D (z≈1.64). Plus a percentage floor (e.g. alert at ≤ 50% of par, urgent at ≤ 20%) as a simple, explainable default for societies without failure history. These percentages are a **design suggestion, not sourced**.
- Also trigger on **faulty units awaiting collection** (count or age), since faulty units piling up is the second reason to visit; and batch both into one visit.
- A days-of-cover display ("at the current rate, spares last ~N days") is easy to compute from the last 90 days of reported swaps and is what VMI tools show (Min-Max Days).
- Parameters should be per society per item (sources stress per-item evaluation) with a global default.

### Gaps
- No source gives an industry-standard default reorder percentage or service level for consumer-grade spares; LED failure rates for FirsThing's fittings would have to come from its own data.
- Textbook formula (Silver–Pyke–Peterson) not directly consulted.

## 3. Keeping customer self-reporting honest: reconciliation, cycle counts, discrepancies, lost units

### Takeaway
Self-reported consumption is reconciled at the next physical count: the technician counts what is actually there (good spares, faulty units), the system compares against the book (ledger) figure, and the difference is posted as an **adjustment with a reason code**, never as a silent overwrite. Variances are reported back to the owner, aged, and trended per site.

### Cited Findings
- Usage capture varies: automatic line-level recording, scanning items as they leave a bin or after a cycle count, or monthly reconciliation from usage reports. — [Cleverence: consignment inventory management](https://www.cleverence.com/amp/articles/for-business/consignment-inventory-management-5827/) (excerpt; vendor blog)
- Cycle counts should explicitly include consigned locations, with variances reported back to the consignor **by item and cause code (damage, shrink, mis-pick)**; count frequency proportional to movement and value; a consignment-specific variance report for joint review with the vendor. — [Cleverence articles](https://www.cleverence.com/amp/articles/for-business/consignment-inventories-4837/) (excerpt; vendor blog)
- Shrink (value) = (book qty − physical qty) × unit cost; causes: theft, damage, miscounts, process errors, supplier short shipments. — [Kardex: warehouse inventory shrinkage guide](https://www.kardex.com/en-us/blog/warehouse-inventory-shrinkage-guide) (excerpt)
- Weak reconciliation between consignor and consignee records, aging exceptions, recurring count variances and slow settlements are signs of control gaps; SLAs should cover count frequency, labelling standards and dispute-resolution timelines; KPIs: on-hand accuracy, shrink rate, reconciliation cycle time. — [Cleverence: consignment inventory problems](https://www.cleverence.com/amp/articles/for-business/consignment-inventory-problems-4821/) (excerpt; vendor blog)
- Oracle cycle counts: consigned and owned stock of the same item get **separate count sequences**; a negative count adjustment on consigned stock is treated as consumption (implicit transfer to owned + **consumption advice**); a positive adjustment cannot push consigned quantity above the total quantity ever received from the supplier. — [Oracle: Cycle Counts and Consigned Inventory](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/25d/famml/cycle-counts-and-consigned-inventory.html)
- Salesforce: discrepancies are recorded as **Adjusted** transactions (editing quantity on hand). — [ProductItemTransaction](https://developer.salesforce.com/docs/atlas.en-us.field_service_dev.meta/field_service_dev/sforce_api_objects_productitemtransaction.htm) (excerpt)
- HPE's model puts the transaction-recording duty on the customer and requires a secure stocking location. — [HPE](https://www.hpe.com/au/en/collaterals/collateral.a50006524enw.html) (excerpt)

### Inferences
- Apply Oracle's two rules directly: (a) a missing spare found at a count is a *consumption/loss* event, not a correction of history; (b) a positive adjustment can never make the site hold more than was ever delivered there (cap at total fill-ups − total collections).
- Three numbers must reconcile at each visit: reported swaps (R), faulty units found (F), good spares found (G). Book identity: G_expected = par_before − R; F_expected = R (minus anything collected). Typical discrepancy classes worth separate reason codes: *faulty missing* (R=25, F=23 → 2 units unaccounted: lost/discarded/unreported reuse), *swap not reported* (G lower than book but F matches the gap), *over-reported* (F < R and G higher than book), *good unit found faulty-bin / faulty unit mixed into good*.
- Keep the society's report and the technician's count both on record; the visit's count is the authoritative physical figure; the difference posts as an `adjust` with reason and is visible to both sides (dispute window). Trend variance per society to spot chronic under-reporting.
- A count at every exchange visit is effectively a per-visit cycle count; for a tiny stock (≈50 units) counting everything each visit is cheap and is the honest default.
- Serial/QR tracking (FirsThing already codes lights) can make faulty-unit returns verifiable: the technician scans each faulty unit collected, matching it to an installed unit — this is the strongest anti-gaming control, though optional for low-value items.

### Gaps
- Most reconciliation sources are vendor blogs (Cleverence, Kardex); only Oracle is a primary system doc. No source found specific to *customer-reported* spare swaps in housing or facilities.

## 4. Exchange visit workflow: task, assignment, partial fulfilment, proof of delivery, faulty-unit disposition

### Takeaway
Pattern: consumption creates an expected return; a replenishment request/task is raised; the technician ships/brings replacements; receipt is recorded **as a quantity against the expected quantity** (so partial delivery or partial return leaves the remainder open); returned faulty units are given a **processing action / routing** (back to repair, return-to-vendor for warranty, or scrap) and aged until received.

### Cited Findings
- Dynamics 365: RMA product quantity (authorised) vs RMA receipt product quantity (received) — separate records, so partial returns stay open; processing actions Create RTV / Return to warehouse / Change ownership; RTV status approved → shipped → received; optional credit. — [Microsoft Learn: Process a return](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)
- Dynamics 365 supports three out-of-box return types: return to warehouse, return to vendor, change of equipment ownership. — [Microsoft Learn: inventory, purchasing and returns overview](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview) (excerpt)
- ServiceMax AE: separate return order (defective) and product request (replacement), each submitted; receipt of the defective confirmed by the repair centre, then asset status/location updated; repaired units restocked. — [ServiceMax: Advanced Exchange](https://support.ptc.com/help/servicemax_asset360/en/articles/asset-360/advanced-exchange.html)
- Oracle Service Logistics: a scheduled process lists excess and **defective parts sitting in technician trunk stock** so you can check they are returned on time; **return routing rules** decide automatically which warehouse/repair location a defective goes to; an RMA number tracks receipt of defective parts. — [Oracle: Route and Return Field Service Parts](https://docs.oracle.com/en/cloud/saas/service-logistics/25b/fasul/route-and-return-field-service-parts.html), [Oracle: What is Return Routing](https://docs.oracle.com/en/cloud/saas/service-logistics/24a/fasul/what-is-return-routing.html) (excerpts)
- Core/defective returns lose value as the supplier's return window approaches; recommended reminders keyed to each supplier's window and dashboards for average time to return, % successful returns, monthly credit received. — [ECI: From field to finance](https://www.ecisolutions.com/blog/field-service/from-field-to-finance/) (excerpt; vendor blog)
- Example warranty rule (one automotive OEM): parts not received by the due date are debited; shipping documentation/tracking needed for disputes. — [NHTSA TSB MC-11010488](https://static.nhtsa.gov/odi/tsbs/2024/MC-11010488-0001.pdf) (excerpt; single-manufacturer example)
- SAP consignment pick-up returns stock to the plant's normal stock without changing valuation (vendor never lost ownership). — [SAP Help](https://help.sap.com/saphelp_46c/helpdata/en/8a/1a20924e4211d182be0000e829fbfe/content.htm)

### Inferences
- Exchange visit for FirsThing, mapped to these patterns:
  1. **Trigger** (threshold from §2, or faulty-pending count/age, or society request) creates one replenishment task per society: "bring N good, collect M faulty", N = par − good on hand, M = faulty pending.
  2. **Assign** to field crew; reserve N units from warehouse/van stock (issue slip in FirsThing's existing stock workflow).
  3. **On site**: count good spares and faulty units (reconciliation, §3); record delivered quantity and collected quantity separately. Partial fulfilment (brought 20 of 25) leaves the 5 open on the same task or spawns a follow-up — the Dynamics/ServiceMax "requested vs received" split.
  4. **Proof**: society representative acknowledges counts (name + signature/photo/OTP); the acknowledgment is the receipt for both directions. No primary source specifically prescribed the POD format for this — design choice.
  5. **After return**: each faulty unit goes to a disposition queue — warranty claim / return-to-supplier (RTV), repair, or scrap — with an age clock if the supplier has a claim window.
- Treat collected faulty units as stock at a "faulty / in transit" location until dispositioned, so they are never invisible (Oracle trunk-stock check pattern).

### Gaps
- No source found describing signed proof-of-delivery specifically for consignment top-ups at a customer site; Salesforce receipt fields unconfirmed.
- Supplier warranty windows for LED lights in India not researched (outside scope).

## 5. What the customer-facing portal typically shows; standard data-model terms

### Takeaway
Little primary documentation exists on customer portals for site spares; VMI supplier portals and HPE's on-site management solution show on-hand by item, thresholds (min/max or days), and transactions. Standard vocabulary is well established and worth adopting.

### Cited Findings
- Oracle supplier portal: when the supplier owns thresholds, min-max quantities are maintained on the Manage Inventory page in the Supplier Portal or via the VMI Items REST service. — [Oracle: Minimum and Maximum Inventory Thresholds](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/26a/faucc/minimum-and-maximum-inventory-thresholds.html) (excerpt)
- HPE: the customer scans spares into an on-site management solution and records transactions. — [HPE](https://www.hpe.com/au/en/collaterals/collateral.a50006524enw.html) (excerpt)
- Terms in use across sources: **inventory location / stocking location**, **product item / quantity on hand** (Salesforce); **special stock / consignment stock, fill-up, issue, pick-up** (SAP); **RMA, RMA receipt, RTV, processing action** (Dynamics); **advance exchange, return line, buffer inventory** (Oracle); **return order, product request, received quantity** (ServiceMax); **consumption advice** (Oracle); **trunk stock** (van stock, Oracle); **min-max, days of supply, base-stock** (planning). — sources as cited in §1–§4.

### Inferences
- A society portal page should show, per item: **Spares available (good)**, **Used / replaced to date** (and this month), **Faulty awaiting collection** (with oldest date), **Agreed spare level (par)**, **Next exchange visit** (if scheduled), and a **history** of swaps reported, deliveries and collections with who/when; plus a "Report replaced lights" action and a way to dispute a visit's count. This is a design synthesis; no single sourced portal spec was found.
- Suggested FirsThing vocabulary: *site spares* (location kind), *par level*, *good on hand*, *faulty pending collection* (= pending return), *swap* (customer issue), *top-up* (fill-up), *collection* (pick-up), *exchange visit*, *count variance* (adjustment with reason), *disposition* (warranty claim / scrap / repair).

### Gaps
- No primary vendor documentation of an end-customer (not supplier) portal for consigned spares was found; Salesforce Experience Cloud / ServiceMax customer portal capabilities for inventory were not researched.
