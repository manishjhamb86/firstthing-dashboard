# Separate where a device is from what is wrong with it

The best-practice lifecycle for serialized field devices keeps two facts apart. One is a short list of **custody states**: on order, in office stock, with an employee or in transit, deployed at a society, away with a supplier, and the end states. The other is **condition**, which travels with the unit: good, fault reported, suspect, confirmed defective, or no fault found. Every serious asset tool works this way. ServiceNow HAM makes "Defective" and "Pending repair" substates of In stock and In transit, never of In use ([ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html)). SAP, Dynamics 365, Salesforce, Odoo and Zoho record defectiveness on the return or repair document, not as a stock status a unit can sit in at a customer site ([Microsoft Learn](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)). For FirsThing this means four rules:

- A light that fails at a society stays **deployed with a fault reported** until someone physically removes it.
- Removal is one movement: the failed unit goes into the technician's custody and the replacement goes onto the circuit.
- Back at the office the unit enters **quarantine**. It does not go straight back to stock.
- Inspection decides what happens next:
  - put it back in stock (no fault found);
  - send it to the supplier on a Rule 55 delivery challan for repair (same serial);
  - claim a warranty swap (new serial, linked to the old one);
  - scrap it through a CPCB-registered recycler.

The company's own rules — faulty units come back to the office first, and repaired units return to office stock before redeployment — match what both the tools and the vendors' warranty terms require. The one exception worth allowing is a direct site-to-vendor return, and only when the vendor asks for it. The current code marks a deployed unit as plain `faulty`. That is the one place it departs from practice, and the recommended model at the end fixes it.

## Every tool models custody and condition separately

ServiceNow's HAM model has eight top-level states:

- On order
- In stock
- In transit
- In use
- In maintenance
- Retired
- Missing
- Build

Each state has substates, and the meaning is always the pair. **In stock / Pending disposal** means unused stock waiting for disposal. **In use has no defective substate at all** ([ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html)). ServiceNow's newer CSDM life cycle is the only model that promotes "Defective" to a stage, and even there its only statuses are In Stock and In Transit, meaning stored awaiting disposition or being shipped for return, repair or disposal ([ServiceNow CSDM](https://www.servicenow.com/docs/r/washingtondc/servicenow-platform/common-service-data-model-csdm/csdm-lifecycle-df-tangible-physical.html)).

The ERP and field-service products agree. SAP's serial statuses mark only location: ESTO in stock, ECUS at customer. A return delivery referencing an ECUS serial sets it back to ESTO when the goods are received ([SAP Community](https://archive.sap.com/discussions/thread/1035932)). SAP retired its fine-grained system statuses, including **EINS (inspection stock)**, in favour of user statuses ([SAP Help](https://help.sap.com/saphelp_46c/helpdata/en/34/55cb9098482bc0e10000009b38f91f/content.htm)). The lesson is that a minimal set of states plus separate condition attributes ages better. Dynamics 365 puts the defect on the RMA line, through its Substatus and a Processing Action of Create RTV, Return to warehouse or Change ownership ([Microsoft Learn](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)). **No source reviewed shows a "deployed and defective" combination.** A unit that fails in service keeps its installed status with an open case against it, and changes custody only when it is removed and received.

Custody sits with locations, not states. Dynamics 365 treats every technician truck as a warehouse ([Microsoft Learn](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview)). ServiceNow Field Service uses a "personal stockroom" per agent ([ServiceNow FSM](https://www.servicenow.com/docs/r/field-service-management/work-order-management/create-transfer-order.html)). So "with Ramesh" is a location, not a lifecycle state. FirsThing's `StockLocation.kind employee` already follows this pattern. ServiceNow's In transit carries the same condition substates as In stock (Available, Reserved, Defective), so a failed light in a technician's bag is "in custody / defective" ([ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html)).

## A fault at a society is an event, and removal is the transition

The practitioner guidance distinguishes **the event**, a fault reported while the unit is still installed and running or degraded, from **the custody state after removal**. Two dates matter, and they differ: the date the fault was discovered and the date the unit was removed.

The vendors' claim windows run from discovery, not removal. Signify's professional luminaire warranty (October 2025) requires a claim within **30 days of discovery**. The claim must state:

- product type;
- proof of purchase;
- installation and invoice dates;
- the number and percentage of failures;
- the manufacturing date-code;
- hours burned and switching cycles.

Signify must be given access to the defective product, and may charge for units **not found defective, plus freight, testing and handling** ([Signify](https://www.assets.signify.com/is/content/PhilipsLighting/Assets/philips-lighting/australia/20251007-warranty-policy-for-professional-luminaries.pdf)). Havells-Sylvania likewise wants the defective product remitted within 30 days of discovery ([Havells-Sylvania](https://www.sylvania-lighting.com/media/1097/havells-sylvania-led-warranty-en.pdf)).

That shapes the model. A fault report is a dated record on the deployed unit: reporter, symptom, photo, and whether the unit still works. **The unit keeps counting as installed** until a technician takes it off the circuit. Making "faulty" a state that replaces "deployed" would remove a light from a society's installed count the moment someone complains about it. It would also lose the distinction between "reported at site" and "confirmed at the bench".

Removal should be one ledger transaction with two legs. The failed serial moves from the society to the technician's custody, marked suspect. The replacement serial moves from the technician to the society. Dynamics models the return side the same way: nothing is final until an RMA receipt records what was received, when and by whom ([Microsoft Learn](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)).

**Field staff must not open or repair a luminaire before the RMA.** Signify voids its warranty for unauthorised repairs, and excludes surge and over- or under-voltage damage. Driver failure from humidity, heat and surges dominates LED field failures ([Signify](https://www.assets.signify.com/is/content/PhilipsLighting/Assets/philips-lighting/australia/20251007-warranty-policy-for-professional-luminaries.pdf); [Keil, TU Darmstadt](https://tuprints.ulb.tu-darmstadt.de/23782/1/PhD_thesis_Ferdinand_Keil.pdf)).

## Quarantine at the office turns NFF charges into restocked units

The company's rule that a unit faulty at a society comes back to the office before going anywhere is the right default. Returns guidance says a returned unit should go to a physically separated quarantine with restricted access, and names restocking before QA release, "premature restock", as a failure ([SG Systems](https://sgsystemsglobal.com/glossary/returns-rma-reverse-logistics-quality/)).

Quarantine pays for itself through no-fault-found returns. One trade source puts NFF at "more than half" of electronics returns. The exact share is uncertain, and no LED- or meter-specific rate exists ([SDCExec](https://www.sdcexec.com/warehousing/article/12184784/minimizing-wasted-resources-in-no-fault-found-returns)). Each NFF unit sent to Signify can come back with a bill attached. Re-testing at the office first means an NFF unit goes back to stock instead.

Collecting returns at the office also lets the company file **one claim per vendor per period, grouped by batch and date-code**. That is the population data the warranty terms ask for, including the "50% of products below 70% lumen maintenance" failure definition.

Direct site-to-vendor return is acceptable as a named exception: the vendor collects on site, or an advance-replacement deadline makes routing through the office impractical. The controls stay the same either way:

- an RMA number;
- a challan issued from the site;
- photos and the serial number captured at removal;
- a site → supplier ledger move;
- a due date for the replacement.

The reason for the due date is that TP-Link's advance replacement charges full price if the defective unit is not back within 25 days ([TP-Link](https://www.tp-link.com/us/support/faq/2605/)).

### Repaired units are re-inspected; replacements are new records

Every documented flow brings a vendor-repaired unit back through a receipt before it can be issued again. The Dynamics RTV moves through approved, shipped and received ([Microsoft Learn](https://learn.microsoft.com/en-us/dynamics365/field-service/process-return)). Odoo's repair order runs through Confirmed, Under Repair and Repaired, then returns on a reverse transfer ([Odoo](https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/repairs/repair_orders.html)). ServiceNow's RMA has three outcomes ([ServiceNow docs](https://www.servicenow.com/docs/r/1zMxrAxr2iK81FYv03BwFA/atsBKxe6XWzlaY0I6nWoCg)):

| Outcome | What happens to the asset |
| --- | --- |
| Repaired | Returns as **In stock / Available** |
| Rejected | Stays **In stock / Pending repair** |
| Replaced | The defective asset is **retired as Vendor credit**; the replacement is a separate new asset |

**No tool reviewed has a native "replaces" field.** FirsThing must record that link itself, from the new unit back to the old one.

The warranty on a replacement usually continues the original's term rather than restarting:

| Vendor | Rule for a replacement or repaired unit |
| --- | --- |
| Intel | The balance of the original warranty or 90 days, whichever is greater ([Intel](https://intel.com/content/www/us/en/support/articles/000087560/services/warranty.html)) |
| Apple | The remaining term or 90 days ([Apple](https://www.apple.com/legal/warranty/products/warranty-us.html)) |
| HP | The remaining term or 90 days ([HP](https://www.hp.com/uk-en/privacy/limited_warranty.html)) |
| Cisco | The remaining term transfers once the defective part is received, with a temporary 30 days until then ([Cisco](https://www.cisco.com/c/en/us/products/warranties/warranty-faq.html)) |

The Indian lighting makers' own rules were not found. A sensible default is **max(the original's expiry, receipt + 90 days)** unless the vendor states otherwise.

Signify may also substitute "a comparable product" when the original is discontinued. A different model changes a circuit's wattage, so the substitute must be recorded as a different item type, not as a like-for-like swap.

## Direct-to-society delivery is two movements on one day

None of the tools reviewed has a native "received and installed" serialized transaction. Zoho skips stock for drop shipments and captures serials only on the vendor bill ([Zoho](https://www.zoho.com/sa/inventory/help/drop-shipments/drop-shipments.md); [Zoho KB](https://www.zoho.com/us/inventory/kb/advanced-inventory-tracking/serial-number-on-po.md)). Dynamics lets a PO receipt land directly as products on a work order instead of in a warehouse ([Microsoft Learn](https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview)). ServiceNow always receives into stock, with "Pending install" as the bridge to In use ([ServiceNow docs](https://www.servicenow.com/docs/r/EdiPWhlSAqBiE0AMK4k9bQ/O5b9d9IX2A~C5cvGOR9yHQ)). Odoo's core dropship apparently loses the end customer on each serial. A paid add-on exists to restore it, which shows how poorly naive drop-ship answers "where is this serial now?" ([Viindoo](https://viindoo.com/apps/app/16.0/viin_stock_lot_dropshipping_partner_infor)).

The defensible pattern is a receipt tied to the supplier invoice, which carries the serials, with the society as the first location. Installation is a separate deploy movement in the same transaction. Both rows exist, so the ledger always says the unit was received before it was installed.

## Indian compliance attaches to each physical move

| Movement | Document | Tax treatment |
| --- | --- | --- |
| Society → office (own goods) | Delivery challan / internal gate pass, Rule 55(1)(c), "other than by way of supply" | None; already used for spare-light exchanges |
| Office → supplier for repair or warranty claim | Rule 55 delivery challan marked returnable, with RMA number, serials and value; e-way bill above the value threshold | No tax at dispatch; CBIC FAQ guidance says equipment sent for repair on a returnable basis moves on a challan ([AAP Tax Law](https://www.aaptaxlaw.com/gst-online/delivery-challan-under-gst-when-to-issue.html)) |
| Supplier → office, free warranty repair or replacement | Supplier's challan | **Not a taxable supply, no ITC reversal** ([Circular 195/07/2023](https://gstcouncil.gov.in/sites/default/files/2024-06/circular-cgst-195.pdf)); extended to whole goods by [Circular 216/10/2024](https://gstcouncil.gov.in/sites/default/files/2024-09/circular-no-216-10-2024.pdf) |
| Supplier → office, charged repair | Tax invoice | GST on the charge; ITC available |
| Return to supplier for credit | Debit/credit note | A supply reversal, not a challan move |
| Office → recycler (scrap) | Handover receipt with serials and the recycler's registration | E-Waste Rules 2022: only to a **registered producer, refurbisher or recycler** ([Legal500](https://www.legal500.com/intelligence/india/environment/the-e-waste-management-rules-2022)) |

Rule 55 lets goods move on a serially numbered delivery challan instead of an invoice for reasons other than supply ([Teachoo, reproducing CBIC Rule 55](https://www.teachoo.com/6466/2155/Rule-55-GST---Transportation-of-goods-without-issue-of-invoice/category/Chapter-6-Tax-Invoice--Credit-and-Debit-Notes-Rules-(Rule-46-to-56)/)).

One question is open. If a repair-and-return were treated as **Section 143 job work**, an input not back within one year, or capital goods within three, becomes a deemed supply with ITC reversal plus interest ([GST Council](https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/Job_Work.pdf)). Most practitioners treat it under Rule 55 instead, but no primary CBIC text settles which applies. Keeping a returnable register dated from dispatch covers both readings.

Under the E-Waste Rules, a **bulk consumer** is any entity that used 1,000 or more Schedule I units in a financial year. The 2022 rules dropped the bulk consumer's annual return ([LKS](https://www.lkslaw.com/insights/articles/e-waste-management-rules-2022-an-analysis)). So the recycler's receipt, listing the serials handed over, is the only evidence that the duty was met.

Three points need a CA or the gazette text:

- whether LED luminaires are listed in Schedule I;
- whether scrapped stock needs an ITC reversal under Section 17(5)(h);
- the inter-State case: an office and a society in different States have different GSTINs. The notes did not research it.

## Recommended state set and transition table

**Statuses** — each is a custody fact. Location (office, employee or society) is a separate field.

| Status | Meaning | Counts as installed? |
|---|---|---|
| `in_stock` | Good, at an office or with an employee, available to issue | No |
| `deployed` | On a society's circuit; carries an optional open **fault report** (date discovered, reporter, symptom, photo, working/dead) | Yes, including with a fault reported |
| `faulty` | Removed, or found faulty in office stock; in an employee's custody or in office **quarantine**. Condition: `suspect` → `confirmed` (failure mode, date-code) or `no_fault_found` | No |
| `sent_for_repair` | Away with the supplier on a returnable challan (RMA number, challan number, date sent); same serial expected back | No |
| `awaiting_replacement` | Away with the supplier for a warranty swap; a new serial is expected | No |
| `returned_to_supplier` | Terminal. Supplier kept it (credit, or swapped; links to the replacement) | No |
| `scrapped` | Terminal. Handed to a registered recycler (receipt, recycler registration) | No |
| `lost` | Missing; terminal for counts, but reversible by operations via "found" with a reason | No |
| `written_off` | Terminal. Record correction (count entered too high) | No |

**Transitions** — each is a ledger movement and is refused otherwise.

| From | Event | To | Rule / document |
|---|---|---|---|
| (none) | Receive at office | `in_stock` @ office | Supplier invoice carries serials; incoming inspection |
| (none) | Receive at society | `in_stock` @ society → `deployed` | Two rows in one transaction, same date; supplier invoice |
| `in_stock` | Issue to employee | `in_stock` @ employee | Issue slip |
| `in_stock` | Install | `deployed` @ society | From office or employee custody |
| `in_stock` | Move between offices | `in_stock` | Challan if the offices have different GSTINs |
| `in_stock` | Found faulty in stock | `faulty` (suspect) @ office | Reason, photo |
| `deployed` | Report fault | `deployed` + open fault | Starts the 30-day vendor clock; still counted installed |
| `deployed` | Remove and replace | `faulty` (suspect) @ employee; replacement `in_stock` → `deployed` | One transaction; serials and photos; no opening in the field |
| `deployed` | Remove (no fault) | `in_stock` @ employee | Return slip |
| `faulty` @ employee | Bring back | `faulty` @ office (quarantine) | Gate pass / Rule 55(1)(c) challan |
| `faulty` @ office | Inspect: no fault found | `in_stock` | Re-test record; NFF noted against the serial |
| `faulty` (confirmed) @ office | Send for repair | `sent_for_repair` | Rule 55 returnable challan, RMA number; e-way bill above the threshold |
| `faulty` (confirmed) @ office | Claim warranty swap | `awaiting_replacement` | RMA number, challan; batch claim with date-codes and burn hours |
| `faulty` @ office | Scrap | `scrapped` | Approval; registered recycler receipt |
| `faulty` @ office | Return for credit | `returned_to_supplier` | Debit/credit note |
| `faulty` @ society | Direct return to supplier (exception) | `sent_for_repair` / `awaiting_replacement` | Only with a vendor RMA; challan issued from the site |
| `sent_for_repair` | Repaired, back | `faulty` → inspect → `in_stock` @ office | Supplier challan (free) or invoice (charged); never directly to a society |
| `sent_for_repair` | Supplier says not repairable | `faulty` @ office, or `returned_to_supplier` | Records the outcome |
| `awaiting_replacement` | Replacement received | old → `returned_to_supplier`; **new serial** `in_stock` @ office | New unit has `replacesUnitId`; warranty = vendor rule, default max(remaining, +90 days) |
| any non-terminal | Not found | `lost` | Reason; operations |
| `lost` | Found | `faulty` (suspect) @ office | Re-inspected before reuse |
| `deployed` | Count correction | `written_off` | Operations, reason |
| terminal | anything | refused | History kept; records never deleted |

## Conclusion

The current FirsThing rules are mostly right. A faulty unit cannot be deployed, repairs return to office stock, a deployed unit must come back before it can be scrapped or returned to the supplier, and the end states are terminal. The real gaps sit at the edges:

- `faulty` is used on a deployed unit, which takes a light off the installed count when someone reports it, and loses the gap between "reported" and "confirmed";
- there is no quarantine or no-fault-found outcome, so a perfectly good unit has no way back;
- a warranty swap has no state of its own, so a new serial cannot be linked to the old one.

Splitting the fault report from custody, and adding a second "away with supplier" state for swaps, closes all three gaps without enlarging the state machine much.

The other implication is operational, not technical. The per-unit dates this model collects — installation, discovery, removal, date-code and the circuit's working hours — are exactly the evidence vendors require for a claim. FirsThing's 24-hour basement circuits burn about twice the 4,380 hours a year that Signify's warranty assumes, so warranty claims will be contested on burn hours. A lifecycle that records those dates from day one is what keeps a claim payable.
