# How ERP and field-service tools handle serialized stock: receipt at site, install, faulty at site, return/repair

Scope covered: SAP (serial number / equipment statuses, returns, in-house repair), Odoo (repairs, scrap; dropship only partly), Zoho Inventory (drop shipments, serials on bills, credit-only returns), Microsoft Dynamics 365 Field Service (warehouses incl. trucks, PO to work order, RMA/RTV), Salesforce Field Service (return orders, product transfers, van stock). India: Rule 55 delivery challan / job work.

Source quality: Microsoft Learn, Zoho help and Odoo docs were read first-hand. SAP Help pages on statuses were thin or obsolete, so SAP status meanings rest on SAP Community answers and an SAP Help page listing retired statuses. Salesforce developer pages returned 403 to the fetch tool, so Salesforce findings come from search-result snippets of developer.salesforce.com pages and are not verified in full text.

## 1. Drop-ship / direct-to-site receipt: how the serial is recorded and how the supplier invoice links

### Takeaway
None of the tools found models "received and installed in one step" as a native serialized transaction. Zoho skips stock entirely for drop ships and captures serials on the vendor bill. Dynamics 365 Field Service lets a PO receipt go straight onto a work order as a work order product (consumed at the job) instead of into a warehouse. SAP and Odoo route a direct delivery through a virtual or partner location, but I could not source the details.

### Cited Findings
- **Zoho Inventory drop ship.** A confirmed sales order (no invoices or packages) → More → Dropship (Partial/Complete) opens a new purchase order with the **Dropship To** address prefilled from the SO. The PO appears under the SO's **Dropshipments** tab. No package is created, because the vendor ships. Fulfilment = raise a **bill** against the drop-shipped PO, which moves the SO from Confirmed to **Fulfilled**. The docs say nothing about stock levels changing. — [Zoho Inventory: Drop shipments](https://www.zoho.com/sa/inventory/help/drop-shipments/drop-shipments.md)
- **Zoho serial numbers.** Serials can be entered only on **bills and invoices**, not on POs (create a bill, or convert the PO to a bill). The item must have "Track serial numbers" ticked, and serial tracking must be enabled in Settings › Preferences › Items. — [Zoho KB: serial number on PO](https://www.zoho.com/us/inventory/kb/advanced-inventory-tracking/serial-number-on-po.md)
- **Zoho gap (community).** Users report there is no field for carrier or tracking number on a drop-shipped PO. — [Zoho community thread](https://help.zoho.com/portal/fr/community/topic/is-it-possible-to-track-drop-shipments-in-zoho-inventory-books)
- **Dynamics 365 Field Service, PO straight to the job.** POs "order products for a warehouse" or "directly for a work order so that on-site work can be completed". The receipt is a **purchase order receipt** plus **purchase order receipt product**, which either adds to warehouse inventory or "add[s] them as work order products". — [Microsoft Learn: Overview of inventory, purchasing, and returns](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview)
- **Dynamics 365 consumption.** A work order product with **Line Status = Used** deducts inventory from its warehouse (typically the technician's truck). Estimated + Allocated = Yes only reserves. Every change writes an **inventory journal**, which acts as the ledger. — [Microsoft Learn overview](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview)
- **Odoo drop ship (third-party evidence only).** On a core Odoo dropship picking the only partner shown is the supplier, not the customer. An add-on (Viindoo, OPL-1) is sold to stamp the sales order's customer onto each lot/serial when the dropship transfer is confirmed. — [Viindoo: viin_stock_lot_dropshipping_partner_infor](https://viindoo.com/apps/app/16.0/viin_stock_lot_dropshipping_partner_infor)

### Inferences
- The common pattern is that the **vendor bill / GRN is the document that carries the serial** when goods never touch the warehouse (Zoho explicitly, Dynamics via the PO receipt). For FirsThing's direct-to-site case, the defensible model is one receipt record tied to the supplier invoice. The unit's first location is the site, and "installed" is a separate event that can share its date. An alternative is a virtual "in transit to site" location. No vendor shows a single combined "received+installed" status.
- Odoo's core dropship apparently loses the end customer on the lot, which is why a paid add-on exists. That is evidence the "where is this serial now" question is poorly served by naive dropship.

### Gaps
- Odoo's official dropship page could not be fetched (404 at the URLs tried). The route name, locations (Partners/Vendors → Partners/Customers) and lot entry on the dropship picking are unverified.
- SAP third-party order (item category TAS) serial handling was not researched or sourced.
- Whether Dynamics 365's PO-to-work-order receipt creates a **customer asset** automatically was not confirmed.

## 2. Faulty at site: can a unit be flagged defective while installed? What is the standard flow?

### Takeaway
No tool reviewed has a "defective while still installed" stock status. Defectiveness is captured on the **return document**: the RMA line's processing action and substatus (Dynamics), the return order line (Salesforce), credit-only quantity (Zoho), or a repair order (Odoo/SAP). The physical flow is a return transaction from the site/asset, often via the technician's truck or van as a location, to a warehouse, then either repair, return to vendor, or scrap.

### Cited Findings
- **Dynamics 365 RMA.** Inventory › RMAs › New. Fields: **Work Order** (fills the service account), **Substatus** (examples: exchange, repair, retire, upgrade), **Ship Via**. Products are added manually or via **Add Work Order Product** (products used on that work order). Each RMA product has a **Processing Action**:
  - **Create RTV** (set **Vendor**);
  - **Return to warehouse** (set **Return to Warehouse**);
  - **Change Asset Ownership** (set **Change Ownership** account).

  — [Microsoft Learn: Process a return (RMA and RTV)](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)
- **Dynamics 365 RMA receipt.** Nothing is final until an **RMA Receipt** with **RMA Receipt Products** is created, recording what was received, when, and by whom. For inventory-tracked products returned to a warehouse, an inventory journal increases on-hand. "The system automatically adjusts inventory and customer assets." — [Process a return](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return); [Overview](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview)
- **Dynamics 365 return reasons.** Listed reasons include defective, customer dissatisfied, off-site repair at provider/manufacturer, and an ending lease. Returns can be tracked in a **customer asset's service history**. The RMA product entity has a **Customer Asset** lookup. — [Overview](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview); [msdyn_rmaproduct entity](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_rmaproduct)
- **Salesforce return orders.** Return orders track "customer returns, customer repairs, or the return of inventory from a technician's van stock to a warehouse or supplier". Each **ReturnOrderLineItem** must reference a product, product item, asset, product request line item or order product. For van→warehouse, the van is the source location and the warehouse the destination. A **ProductTransfer** can link to the return line (ReturnOrderLineItemId) and records the source product item, destination location, and quantity sent/received. — search snippets of [ReturnOrder](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/sforce_api_objects_returnorder.htm), [ProductTransfer](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/sforce_api_objects_producttransfer.htm) (full pages 403 to fetch)
- **Salesforce known gap (community, not official).** A user reports that parts returned against a return transfer had to be removed by hand from the technician's warehouse. — [Trailblazer thread](https://trailhead.salesforce.com/trailblazer-community/feed/0D5KX00000pPFvx0AG)
- **Zoho damaged returns.** On a sales return, enable "This sales return contains credit-only goods" for damaged/expired items. This splits the line into **Return Quantity** (received back into stock) and **Credit-Only**. Credit-only quantity "will not be taken into stock". For serial-tracked items, serials are recorded for both the receivable and credit-only quantities. — [Zoho KB: credit-only items](https://www.zoho.com/inventory/kb/sales-returns/credit-only-items.html); [Zoho KB: advanced return tracking](https://www.zoho.com/inventory/kb/sales-returns/advanced-return-tracking.html)
- **SAP serial statuses (community-sourced).**
  - **ESTO**: serial in stock (set at goods receipt).
  - **ECUS**: at customer (set by goods issue / PGI of a delivery).
  - **AVLB**: available (not yet in any stock).
  - A return delivery referencing the ECUS serial sets it back to ESTO on goods receipt.
  - Manual change in IQ02 is a last resort, discouraged.

  — [SAP Community thread](https://archive.sap.com/discussions/thread/1035932); [SAP Community thread](https://archive.sap.com/discussions/thread/1828597)
- **SAP "installed".** Equipment carries a separate **INST** (installed) status at the customer site, alongside ECUS. Sourced only to a non-SAP slide deck. — [SAP Customer Service slides](https://docs.google.com/presentation/d/1Pva0PY29n0bMYUbLjRI5bcSnW1InXSnFr2Qgz-frsmE/htmlpresent)
- **SAP obsolete statuses.** These serial statuses are no longer supported: SLOR (assigned in sales order), ESER (in service contract), **EINS (in inspection stock)**, ETRA (in transfer stock), EAUS (withdrawn from warehouse). SAP recommends equipment-category user statuses instead. So "EINS = installed" in the brief is **incorrect**: EINS meant inspection stock and is retired. — [SAP Help 4.6C: no-longer-supported statuses](https://help.sap.com/saphelp_46c/helpdata/en/34/55cb9098482bc0e10000009b38f91f/content.htm)
- **SAP EDEL.** I found no reliable definition. — [search results only](https://www.scribd.com/document/251328137/SAP-Status-Code-Table)

### Inferences
- The industry pattern separates two things. **Location/stock state** is ESTO/ECUS, a warehouse, or a truck. **Condition/disposition** is carried by the return or repair document: substatus, processing action, credit-only. A unit that is faulty but still installed stays in the "at customer / installed" state with an open service case or RMA against it. It changes stock state only when it is physically removed and received. This supports FirsThing keeping "faulty" as a condition flag or an open case on a deployed unit, rather than a stock status it can sit in at a site, or else treating it as removed.
- SAP's advice to move away from fine-grained system statuses towards user statuses suggests a minimal set of stock statuses plus separate condition attributes ages better.

### Gaps
- No primary source found for a "quarantine/defective location" convention in these tools. Odoo and Zoho docs did not name one; Dynamics uses ordinary warehouses. This is likely a configuration choice (a separate warehouse/location for defectives), but it is unsourced.
- Salesforce serialized-product handling (SerializedProduct object, statuses) could not be read (403).

## 3. After vendor repair: back to stock first or straight to a site? Repair (same serial) vs replacement (new serial)

### Takeaway
The documented flows return repaired goods **through a receipt**: Dynamics RTV statuses (approved/shipped/received), Odoo's return-to-customer reverse transfer, and SAP in-house repair following a customer return. None documents sending a vendor-repaired unit directly to a different site. No source found explicitly models "vendor sent a replacement with a different serial".

### Cited Findings
- **Dynamics 365 RTV.** Created from the RMA via **Create RTV** and listed under Field Services › Inventory › RTVs. The user updates the RTV **System Status** as the return is approved, shipped and received. Optional customer credit: set **Credit to Account = Yes** on the RMA product, then **Credit To Customer** from the RMA receipt. — [Process a return](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)
- **Odoo repair order.**
  - Fields: Customer, **Product to Repair**, **Return** (links the RO to the return it came from), **Under Warranty** (customer not charged for parts), Scheduled Date, Responsible.
  - Buttons and resulting states: Confirm Repair → **Confirmed** (reserves parts), Start Repair → **Under Repair**, End Repair → **Repaired**, plus Cancel Repair.
  - Parts lines have Type **Add / Remove / Recycle**.
  - A non-warranty repair uses Create Quotation → sales order to invoice parts and labour.
  - The repaired item goes back to the customer through the return's reverse transfer (Source Document "Return of WH/OUT/…"), which has a Repair Orders smart button.

  — [Odoo 17: Process repair orders](https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/repairs/repair_orders.html)
- **SAP S/4HANA In-House Repair (3XK, Cloud Public Edition).** A customer return is created first, then the in-house repair as a follow-up. A decide step chooses repair or **Return to Customer** (no repair order). One repair order is created per repair object. Only serial numbers with an equipment record can be processed. The serial number profile must use the ADVR (or SDRE) procedure. — [SAP Learning: In-house repair process steps](https://learning.sap.com/courses/implementing-in-house-service-processes-in-sap-s-4hana-cloud-public-edition-service/explaining-the-process-steps-for-in-house-repairs_a5ddc919-9c1b-435b-b031-d413d9182f6c); [SAP Learning: integration with logistics](https://learning.sap.com/learning-journeys/implement-sap-s-4hana-cloud-public-edition-for-service/explaining-the-integration-between-an-in-house-repair-and-logistics_c99315c6-6beb-487c-9859-7001d606dcef); [SAP KBA 3534033](https://userapps.support.sap.com/sap/support/knowledge/en/3534033); [SAP KBA 3621003](https://userapps.support.sap.com/sap/support/knowledge/en/3621003)
- **SAP subcontracted repair.** A subcontracting variant of in-house repair exists, requiring business functions LOG_MM_SERNO and LOG_EAM_ROTSUB. — [SAP blog (2014)](https://blogs.sap.com/2014/10/13/sub-contracting-for-in-house-repair-process/)

### Inferences
- Same-serial repair = the unit's identity persists and it re-enters stock on the RTV/repair receipt. A vendor replacement is, in all these tools, simply a **new receipt of a new serial** plus closing the old serial as returned/scrapped. There is no evidence of a "replaced-by" link field in core docs. FirsThing should record that link itself (old unit → returned to supplier / replaced; new unit received with a reference to it).
- Receiving back into a warehouse before redeployment is the documented norm. Shipping straight to another site is possible only as a separate issue/transfer after the receipt.

### Gaps
- No source found on a native "replacement serial" field in any of the five tools.
- Whether Odoo's Repairs module changes the lot's location during repair (e.g. to a repair location) is not stated in the fetched page.

## 4. Scrap, write-off, lost: how recorded, terminal or not

### Takeaway
Scrap is a stock move to a **virtual scrap location** (Odoo) or a negative inventory adjustment (Dynamics). Zoho's credit-only quantity never re-enters stock. SAP community suggests the inactive status INAC for units that should accept no more transactions. Reversibility is not documented by any of these sources.

### Cited Findings
- **Odoo scrap.** Inventory › Operations › Scrap creates a scrap order (SP) moving goods from their location to **Virtual Locations/Scrap** (a database record, not a physical space). A Lot/Serial field appears for tracked products when scrapping from an operation. All-time scrapped quantities are visible as Current Stock of the Virtual Locations/Scrap location. The page says nothing on reversal. — [Odoo 18: Scrap inventory](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/scrap_inventory.html)
- **Dynamics 365 adjustments.** Inventory adjustments add or subtract stock, e.g. "to reflect shrinkage and defects". Field Service does not stop negative inventory by default. — [Overview](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview)
- **Zoho credit-only.** Credit-only quantities "will not be taken into stock". One source says credit-only serials cannot be used in future transactions (search snippet; the fetched KB page only confirmed "not taken into stock"). — [Zoho KB: credit-only items](https://www.zoho.com/inventory/kb/sales-returns/credit-only-items.html)
- **SAP left-at-customer or scrapped.** A community answer suggests setting system status **INAC** (inactive: no more transactions), or a custom exit, when a returned/at-customer serial was scrapped. — [SAP Community: returns for serialized products](https://community.sap.com/t5/enterprise-resource-planning-q-a/returns-for-serialized-products/qaq-p/13585864)

### Inferences
- Treating scrapped/lost/returned-to-supplier as terminal (as FirsThing's inventory.ts already does) matches the "no more transactions" intent of SAP INAC and Zoho credit-only serials. Odoo technically allows moves out of a virtual location, so terminality there is by convention.

### Gaps
- None of the sources has a distinct "lost" status. Lost is presumably an adjustment with a reason; unsourced.

## 5. Technician/van stock as a location

### Takeaway
Both field-service products model the truck/van as an ordinary inventory location. Dynamics 365 Field Service uses a **warehouse** per truck, defaulted per bookable resource. Salesforce uses a **Location** (van) holding **ProductItems**, moved by **ProductTransfer** and returned with **ReturnOrder**.

### Cited Findings
- **Dynamics 365 warehouses.** A warehouse is "any company location that holds inventory", including **technician trucks**. Assigning a warehouse to each **bookable resource** makes work-order product usage deduct from that truck. **Inventory transfers** move stock warehouse→truck, and truck→truck in the mobile app. Product Inventory tracks Quantity Available / Allocated / On Hand / On Order. — [Microsoft Learn overview](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview)
- **Salesforce product items.** A ProductItem records the stock of a product at a location, with quantity updated automatically on transfer or consumption. ReturnOrderLineItem.ProductItemId marks where the product sat at the start of the return (e.g. the van). — search snippets of [Field Service Inventory Management Data Model](https://developer.salesforce.com/docs/atlas.en-us.field_service_dev.meta/field_service_dev/fsl_dev_soap_inventory.htm) (403 to fetch)

### Inferences
- FirsThing's `StockLocation.kind employee` (custody per person, from the 2026-11-23 stock workflow) matches the Dynamics/Salesforce van-as-location pattern. A defective unit removed at a site would travel back in that person's location before a warehouse receipt.

### Gaps
- Neither source covers whether defective units in a van are segregated (separate bin/location) from good stock.

## India-specific: goods sent to a vendor for repair

### Takeaway
Goods moving to a supplier for repair, or to a job worker, travel on a **delivery challan under CGST Rule 55**, not a tax invoice. For job work there are return time limits (inputs 1 year, capital goods 3 years) and ITC-04 reporting.

### Cited Findings
- Rule 55 (CBIC) allows transportation of goods without an invoice on a serially numbered delivery challan in listed cases, including job work and transport "for reasons other than by way of supply". — [CBIC: Rule 55](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule55_v1.00.html) (not fetched; listed in search results)
- A job-work challan must carry serial number, date, name, address and GSTIN. Inputs must return within 1 year and capital goods within 3 years, or are deemed supplied (section 143). — [Tally: job work under GST](https://tallysolutions.com/gst/job-work-transactions-under-gst/)
- **ITC-04 frequency conflicts.** One source says quarterly; ICMAI material says half-yearly after Sep-2021. Check on the CBIC portal. — [ICMAI GST PPT](https://icmai.in/upload/Taxation/Courses/PPT/GST_12_1401_2023_1_A.pdf)

### Inferences
- A unit sent back to a supplier for **repair** (FirsThing owns it and expects it back) is plausibly a Rule 55 "other than by way of supply" challan movement. A **return for credit/replacement** is a supply reversal (debit note) instead. The RTV record should carry the challan number.

### Gaps
- I did not read the Rule 55 text itself to confirm which clause covers repair-by-supplier versus job work. A CA should confirm.
