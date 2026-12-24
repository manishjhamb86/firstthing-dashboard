# RMA, reverse logistics and warranty handling of failed serialized devices (India focus)

Scope: LED luminaires, smart meters and network routers installed at customer sites (housing societies). This covers the flow from detecting a failure to the unit's final disposition, with the controls and records each step needs.

Source caveat: most material on RMA practice comes from vendors and practitioners. No single standard exists, and no RLA or CSCMP primary document was retrieved. The GST and e-waste sources are primary where marked (a CBIC/GST Council circular, a gazette rule); the rest are secondary.

## 1. Should a failed unit always come back to the company's warehouse before going to the vendor, or is direct site-to-vendor return acceptable?

### Takeaway
The default should be **site → own store (quarantine) → inspect → vendor**. Direct site-to-vendor shipping is acceptable only as a named exception: the vendor requests it in writing, gives an RMA number, and the dispatch still goes out on its own delivery challan with a ledger entry. The main reasons are:
- no-fault-found returns are common, and vendors charge for them;
- vendors demand failure evidence and batch data;
- a GST document trail has to exist for every movement;
- collecting returns in one place lets them be batched into one RMA per vendor.

### Cited Findings
- Returns should default to a quarantine zone that is physically separated, with role-limited access and quarantine labels so items "cannot be picked inadvertently". Restocking before QA ("premature restock") is a named failure; the guidance is to default to Quarantine and require QA release. — [SG Systems glossary: Returns (RMA)](https://sgsystemsglobal.com/glossary/returns-rma-reverse-logistics-quality/)
- No-fault-found (NFF) returns are a large share of electronics returns. One trade source says "more than half"; a ModusLink-attributed snippet says 68% NFF against 5% real defects. The figures likely come from different datasets and are indicative only. — [SDCExec: Minimizing wasted resources in NFF returns](https://www.sdcexec.com/warehousing/article/12184784/minimizing-wasted-resources-in-no-fault-found-returns)
- A practitioner source argues that over 50% of RMA product is best handled at the customer site, by field engineers reclassifying NFF units as good or fixing the root cause there, which saves two shipping legs. This supports testing before a unit enters the RMA pipeline. — [Circuits Assembly: Connecting the dots, lean and field service](https://circuitsassembly.com/ca/features-itemid-fix/401-getting-lean/36760-connecting-the-dots-lean-and-field-service.html)
- An NFF finding is defensible only when the return record says the original fault did not recur despite targeted testing. Fields that are always missing from tickets map directly to NFF rates. — [Exxact: No Trouble Found RMA](https://support.exxactcorp.com/hc/en-us/articles/39999009737367-No-Trouble-Found-RMA); [BesterPCBA: RMA failure analysis loop](https://www.besterpcba.com/rma-failure-analysis-loop)
- **Signify's professional luminaire warranty (primary, Oct 2025, Australia edition)** sets these conditions:
  - claims must be reported within 30 days of discovery, with:
    - product name and type number;
    - proof of purchase, installation date and invoice date;
    - "number and % of failures and manufacturing date-code of failure";
    - application, hours burned and switching cycles;
  - the purchaser must keep "adequate records of operating history" available for inspection;
  - a Signify representative "must have access to the defective Products";
  - defective product is returned only "if requested by Signify… within 30 days of such request";
  - Signify "may charge Customer for returned Products that are not found to be defective… together with the freight, testing and handling costs";
  - replaced products become Signify's property on request;
  - labour for removal and re-installation is not covered.

  [Signify Warranty Policy for Professional Luminaires, Oct 2025](https://www.assets.signify.com/is/content/PhilipsLighting/Assets/philips-lighting/australia/20251007-warranty-policy-for-professional-luminaries.pdf)
- Havells-Sylvania's LED lamp warranty says the defective product "shall be remitted to one of Havells Sylvania's representatives within 30 days after discovery". Feilo Sylvania asks for the defective product to be returned to its local office during the warranty period; the company pays reasonable return freight. — [Havells-Sylvania LED warranty PDF](https://www.sylvania-lighting.com/media/1097/havells-sylvania-led-warranty-en.pdf) (European Havells-affiliated policy; Havells India's own luminaire terms were not found)
- Network-equipment OEMs run two models:
  - **Standard RMA:** the defective unit goes to the vendor first, then the replacement ships (TP-Link).
  - **Advance replacement:** the replacement ships first; the defective unit must come back by a deadline, for example 25 days, or the full price is charged (TP-Link). Cisco takes returns through its POWR tool with prepaid pickups.

  [TP-Link RMA FAQ](https://www.tp-link.com/us/support/faq/2605/); [Cisco advance replacement / POWR FAQ](https://www.cisco.com/c/en/us/buy/product-online-web-returns/powr-faq.html)
- In advance replacement, the warranty term follows the unit: Cisco assigns a temporary 30-day warranty to the dispatched part, and "your remaining Warranty term is transferred to the replacement part when Cisco receives the original defective part". So an unreturned defective unit has a direct cost and affects warranty. — [Cisco Hardware Warranty FAQ](https://www.cisco.com/c/en/us/products/warranties/warranty-faq.html)
- In the depot-repair model, the unit moves customer → depot → repair → stock; an advance exchange means "only one on-site intervention is required and the refurbished unit ends up in inventory". — [ServiceMax: depot repair](https://fsd.servicemax.com/2022/01/04/will-there-be-an-uplift-in-depot-repair/)

### Inferences
- **Who sees the unit first.** Vendors (Signify) reserve the right to see the failed unit and to charge for NFF. So the company should see it first: re-test it, record the failure mode and date-code, and only then raise the RMA. This turns potential NFF charges into "returned to stock" outcomes.
- **Claim cadence.** The claim data vendors ask for (failure %, date codes, burn hours) is per batch or per population, not per unit. Collecting returns at the store allows one claim per vendor per period, aggregated by batch, which also reaches failure-rate thresholds such as "50% of products below 70% lumen maintenance".
- **Ownership and the ledger.** "Defective products become Signify's property once replaced" means a unit sent to a vendor may never come back. The ledger must record it as "returned to supplier — final", or "awaiting replacement", with the replacement linked to it.
- **When direct site-to-vendor return is acceptable:**
  - the vendor collects on site (a representative inspects in place, or the vendor's courier picks up);
  - the unit is heavy, hazardous or bulky;
  - an advance-replacement deadline makes routing through the store impractical.

  Controls in each case:
  - an RMA number recorded first;
  - a delivery challan issued from the site location (the unit is still the company's goods);
  - photos and the serial number captured at removal;
  - the movement recorded in the ledger as site → vendor;
  - a due date for the replacement.

### Gaps
- No RLA, CSCMP, Gartner or Deloitte primary guidance was retrieved on the depot-versus-direct question specifically.
- No reliable NFF rate specific to LED luminaires or smart meters was found.

## 2. Is "faulty" a status while the unit is still installed? What happens on removal?

### Takeaway
Best practice separates **the event** (fault reported or suspected, while the unit is still installed and in service or degraded) from **the custody/condition state after removal** (defective-in-transit → quarantine → inspected). A reported fault should not change where the unit is. Removal is a physical move that carries the condition with it: the unit goes "installed at site" → "with technician / in transit (suspect)" → "store, quarantine".

### Cited Findings
- Vendors' claim procedures run from "discovery". Signify and Havells-Sylvania both count 30 days from discovery, so the date the fault was first reported is a record the company needs, separate from the removal date. — [Signify warranty policy](https://www.assets.signify.com/is/content/PhilipsLighting/Assets/philips-lighting/australia/20251007-warranty-policy-for-professional-luminaries.pdf); [Havells-Sylvania](https://www.sylvania-lighting.com/media/1097/havells-sylvania-led-warranty-en.pdf)
- Containment actions are distinct from root-cause statements. — [BesterPCBA](https://www.besterpcba.com/rma-failure-analysis-loop)
- Returns should be triaged by their condition on receipt:
  - unopened: visual/identity check;
  - opened but intact: sampled testing;
  - damaged or abused: no restock.

  [SG Systems glossary](https://sgsystemsglobal.com/glossary/returns-rma-reverse-logistics-quality/)
- Field techs triage first: "simple things are customer replaceable, some repairs can be done in the field, others only in a fully equipped depot". — [ServiceMax](https://fsd.servicemax.com/2022/01/04/will-there-be-an-uplift-in-depot-repair/)
- EESL's street-lighting programme treats the complaint as the trigger: complaints are "redressed in 48–72 hours", using a complaint app. This is an SLA on the event, not a warranty term. Field reports say the SLA is often not met. — [Business Standard 2016](https://business-standard.com/article/news-cm/eesl-assures-of-high-quality-led-street-lights-conforming-to-bis-standards-116092900941_1.html); [Tribune, Chandigarh](https://m.tribuneindia.com/news/chandigarh/dark-spots-highlight-poor-state-of-affairs-in-chandigarh-512452)

### Inferences
- **Model "fault reported" as a flag or event on an installed unit,** with date, reporter, symptom and photo, and whether it is still working (degraded) or dead. The unit stays at its location and counts as installed until it is physically removed. A unit with a fault reported can be "pending replacement" while still installed.
- **On removal,** write one movement that does two things in the same transaction: moves the unit from the site to the technician (or in transit), and moves the replacement from the technician to the site. Carry the "suspect/defective" condition with the removed unit. Never return a removed unit to "available" without inspection.
- **Do not let "faulty" mean both** "reported at site" and "confirmed at bench". Use distinct states:
  - reported (installed);
  - removed–suspect;
  - quarantine;
  - inspected → confirmed defective, or NFF.

### Gaps
- No industry standard defining state names was found; the names above are synthesis.

## 3. After repair or warranty replacement: re-inspect before stock? How is a replacement with a new serial linked to the original?

### Takeaway
**Yes on re-inspection.** Repaired and replacement units should come back through incoming inspection (quarantine → QA release) before they become available, the same as new receipts. A replacement unit with a new serial is a new asset record linked to the original, for example by a "replaces" or "RMA of" reference. It usually inherits the **remaining** warranty of the original, typically the longer of the remaining term and 90 days, unless the vendor states a fresh warranty.

### Cited Findings
- Returned items default to Quarantine and require QA release before restock. — [SG Systems](https://sgsystemsglobal.com/glossary/returns-rma-reverse-logistics-quality/)
- Warranty on replacement units, by vendor:

  | Vendor | Rule for a replacement or repaired unit |
  | --- | --- |
  | Intel | Balance of the original unit's warranty or 90 days, whichever is greater; the warranty does not restart. ([Intel](https://intel.com/content/www/us/en/support/articles/000087560/services/warranty.html)) |
  | Apple | "Assumes the remaining term of the Warranty or ninety (90) days from the date of replacement". ([Apple](https://www.apple.com/legal/warranty/products/warranty-us.html)) |
  | HP | 90 days after repair or replacement, or the remainder of the original warranty period. ([HP](https://www.hp.com/uk-en/privacy/limited_warranty.html)) |
  | Cisco | The remaining term transfers to the replacement once the original defective part is received; the replacement carries a temporary 30 days until then. ([Cisco FAQ](https://www.cisco.com/c/en/us/products/warranties/warranty-faq.html)) |
- Signify may "repair or replace the Product or the defective part thereof, or reimburse", and may substitute "a comparable product (that can show small deviations in design and product specification)" if the original is discontinued. The retrieved document does not say whether the replacement's warranty restarts. Its warranty periods are LED ≥50,000 h: 5 years; 25,000–50,000 h: 3 years; <25,000 h: 1.5 years. They run from the invoice date (plus a 6-month distribution grace period) and assume at most 4,380 burning hours a year. — [Signify policy](https://www.assets.signify.com/is/content/PhilipsLighting/Assets/philips-lighting/australia/20251007-warranty-policy-for-professional-luminaries.pdf)

### Inferences
- **Replacement units.** Record a replacement unit as a new receipt (its own code), with `replacesUnitId` pointing to the defective one. Set its warranty expiry to the vendor's stated rule, defaulting to max(the original's expiry, receipt + 90 days) when the vendor says nothing. Keep the original's batch, date-code and installation history on the original record.
- **Repairs on the same serial.** Keep the same unit record and add a repair event (vendor, RMA number, repair note, return date). Warranty continues as the vendor states.
- **A "comparable" substitute** (a different model) must be recorded as such. It affects the circuit's load inventory: watts, and the theoretical consumption the savings calculation reads.

### Gaps
- No Indian lighting OEM's (Havells India, Syska, Wipro) published rule on replacement-unit warranty continuation was found.

## 4. Indian compliance: GST for goods sent to a vendor for repair, warranty replacement, job work, e-waste, write-off

### Takeaway
Defective units sent to a vendor for repair, or as a warranty return, and the units coming back move **without a tax invoice, on a delivery challan under CGST Rule 55**: "for reasons other than by way of supply". An e-way bill is needed only above the value threshold (₹50,000). Free warranty replacement is **not a taxable supply and needs no ITC reversal** (Circular 195/07/2023, extended to whole goods by 216/10/2024); GST applies only to any extra amount charged. Section 143 job work, with its one-year/three-year return limits and ITC-04, is the formal route for goods sent out for *processing*; most practitioners treat a repair-and-return on challan as Rule 55, so confirm with a CA. Scrapped LEDs and electronics must go only to a CPCB-registered producer, refurbisher or recycler under the E-Waste (Management) Rules 2022.

### Cited Findings
- **Rule 55 (CGST Rules).** The consignor may issue a delivery challan instead of an invoice for the transportation of goods "for reasons other than by way of supply" (clause (c)), alongside job work (b) and others. The challan is declared as specified in rule 138 (the e-way bill). — [CBIC Rule 55](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule55_v1.00.html) (fetch failed on a certificate error; the text is per the search snippet and [Teachoo's reproduction](https://www.teachoo.com/6466/2155/Rule-55-GST---Transportation-of-goods-without-issue-of-invoice/category/Chapter-6-Tax-Invoice--Credit-and-Debit-Notes-Rules-(Rule-46-to-56)/))
- CBIC FAQ guidance (via secondary sources) says:
  - equipment sent to a manufacturer for repair or calibration on a returnable basis, without sale, can move on a delivery challan;
  - defective parts are sent for repair on a delivery challan with an e-way bill as prescribed;
  - GST is chargeable on the repair amount the repair centre charges, including parts.

  [TaxTMI forum](https://www.taxtmi.com/forum/issue?id=115737); [AAP Tax Law](https://www.aaptaxlaw.com/gst-online/delivery-challan-under-gst-when-to-issue.html). Secondary sources only.
- **Circular 195/07/2023-GST, 17 Jul 2023 (primary; text extracted from the GST Council PDF):**
  - Replacement parts or repair services during warranty, without consideration, are not liable to GST, because the original price "includes the likely cost of replacement… during the warranty period".
  - The manufacturer "is not required to reverse the input tax credit" on these.
  - "If any additional consideration is charged… GST will be payable… with respect to such additional consideration."
  - It also covers distributors replacing on the manufacturer's behalf.

  [Circular 195/07/2023](https://gstcouncil.gov.in/sites/default/files/2024-06/circular-cgst-195.pdf)
- Circular 216/10/2024 clarifies that 195's wording should read "goods or its parts", so it covers whole-unit replacement. — [Circular 216/10/2024](https://gstcouncil.gov.in/sites/default/files/2024-09/circular-no-216-10-2024.pdf); [EY alert](https://www.ey.com/content/dam/ey-unified-site/ey-com/en-in/technical/alerts-hub/documents/cbic-issues-circulars-pursuant-to-recommendations-made-in-50th-gst-council-meeting.pdf)
- **Section 143 (job work).** The principal may send inputs or capital goods without tax if they return within 1 year (inputs) or 3 years (capital goods). The Commissioner can extend this by 1 or 2 years. Otherwise it is a deemed supply on the date sent, with ITC reversal plus interest. ITC-04 is the intimation. — [GST Council Job Work flyer](https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/Job_Work.pdf); [Tally guide](https://tallysolutions.com/gst/job-work-transactions-under-gst/)
- **E-Waste (Management) Rules 2022** (notified 2 Nov 2022, in force 1 Apr 2023):
  - A **bulk consumer** is any entity that used ≥1,000 units of Schedule I EEE in a financial year.
  - A bulk consumer must hand e-waste "only to the registered producer, refurbisher or recycler".
  - The 2016 duties to file an annual return and keep e-waste records were dropped.
  - Producers meet EPR targets by buying certificates from registered recyclers on the CPCB portal (60% for 2023–25, 70% for 2025–27, 80% from 2027).

  [Legal500 overview](https://www.legal500.com/intelligence/india/environment/the-e-waste-management-rules-2022); [LKS analysis](https://www.lkslaw.com/insights/articles/e-waste-management-rules-2022-an-analysis); [gazette copy](https://andamannicobar.gov.in/admin-pannel/pressupload/1780374771_The%20E-Waste(Management)%20Rules-2022.pdf)
- The Rules apply to Schedule I EEE "including their components and consumables which are part of the product at the time of discarding". — [Punjab PCB guidelines](https://ppcb.punjab.gov.in/media/documents/guidelines_E-Waste.pdf)

### Inferences
- **Documents per movement:**
  - **Site → store:** goods moving between the company's own locations, with no supply; a delivery challan or internal gate pass. The project already uses a "delivery challan cum gate pass" under Rule 55(1)(c) for spare-light exchanges.
  - **Store → vendor:** a delivery challan under Rule 55 citing "sent for repair/warranty replacement, returnable", with the RMA number, serials and value. An e-way bill is needed if the value exceeds ₹50,000 (or applicable state limits).
  - **Vendor → store:** the vendor's challan for a free warranty replacement or repair (no GST, Circular 195/216), or a tax invoice for any charged repair (GST payable, ITC available).
- **Keep a returnable register.** Repair returns are tracked against the date sent, so that items still out after 1 year (inputs) or 3 years (capital goods) are reviewed if treated as job work.
- **Scrap/write-off:**
  - record the reason, an internal approval and the inspection result (and the unit's net book value if capitalised);
  - hand over only to a registered recycler or refurbisher, or back to the producer under its EPR take-back;
  - keep the recycler's receipt, registration number and the serials handed over.

  The 2022 Rules dropped the bulk-consumer annual return, but evidence of handover to a registered entity is the only defence that the duty was met.
- **ITC on scrapped stock.** Destroyed or written-off goods generally require ITC reversal under Section 17(5)(h), CGST Act. Not verified in this pass; flag for a CA.

### Gaps
- The exact Schedule I lighting codes (whether LED luminaires and lamps are listed, and under which code) were not confirmed from the gazette text.
- Rule 55 and Section 17(5)(h) could not be fetched directly (certificate error / not fetched).
- No CBIC primary text was found on whether repair-and-return to a vendor is "job work" or Rule 55(1)(c).
- Smart meters: whether a discom-owned meter versus a company-owned meter changes the obligations was not researched.

## 5. LED lighting industry: warranty terms, failure modes, NFF rates

### Takeaway
Professional LED luminaire warranties in 2025–26 run **1.5–5 years, tied to rated life**, and assume about 4,380 burning hours a year (12 h/day). Indian public procurement (EESL) has used **7 years**. Failure is defined as non-functioning, or 50% of products below 70% lumen maintenance. Surges, over- and under-voltage are excluded. Field failures are dominated by the **driver**, mainly from humidity, heat, thermal cycling and surges, not the LED chips. No credible LED-specific NFF rate was found.

### Cited Findings
- Signify's conditions (Oct 2025):
  - the warranty periods given in section 3;
  - a "4380 hours per year" assumption;
  - failure is "a non-functioning product or the event that 50% of the products do not meet a minimum lumen maintenance of 70%";
  - no liability for "supply spikes, over-voltage/under-voltage" beyond specified limits;
  - void if mis-applied or not maintained, or if unauthorised repairs were made;
  - "the manufacturing date of the product has to be clearly readable".

  [Signify policy](https://www.assets.signify.com/is/content/PhilipsLighting/Assets/philips-lighting/australia/20251007-warranty-policy-for-professional-luminaries.pdf)
- Havells-Sylvania LED lamps carry 2–5 years from the invoice date; a lamp is defective below 70% of claimed flux. — [Havells-Sylvania](https://www.sylvania-lighting.com/media/1097/havells-sylvania-led-warranty-en.pdf)
- EESL street lights "conform to BIS specification & carry a 7 year warranty against technical defects". — [Business Standard](https://business-standard.com/article/news-cm/eesl-assures-of-high-quality-led-street-lights-conforming-to-bis-standards-116092900941_1.html); [Powerline 2018](https://powerline.net.in/2018/04/28/street-smart/)
- Prior research finds "the driver is the culprit in most" public-lighting failures. Tests of 27 failed drivers most often showed PCB dielectric breakdown and IC package defects, with humidity a key stressor. — [Keil, TU Darmstadt PhD thesis](https://tuprints.ulb.tu-darmstadt.de/23782/1/PhD_thesis_Ferdinand_Keil.pdf)
- DOE lists heat, thermal cycling, repeated switching and surge or transient events as driver failure causes, and recommends designing surge protection for the worst expected environment. Other luminaire components can dominate system lifetime. — [DOE reliability presentation (Weeks 2016)](https://www.energy.gov/sites/prod/files/2016/02/f29/weeks_reliability_raleigh2016.pdf); [DOE LED luminaire lifetime guide 2014](https://www.energy.gov/sites/prod/files/2015/01/f19/led_luminaire_lifetime_guide_sept2014.pdf)

### Inferences
- **Inspection checklist.** Record symptom, driver output, surge evidence (scorching, MOV failure), water ingress and the date-code. Vendor exclusions (surge, mis-application, unauthorised repair) mean:
  - surge-damaged units are often not warranty-eligible and route to scrap or paid repair;
  - **field techs must not open or repair luminaires** before an RMA, or the warranty is voided.
- **Burn hours matter.** A 24-hour circuit (common in basements and lift lobbies) burns 8,760 h/year, double Signify's assumed 4,380. Rated-life-based coverage may be consumed faster or disputed. Keep each unit's install date and the circuit's working hours, because vendors ask for "hours burned and switching cycles".
- **Smart meters and routers** typically carry 1–3-year OEM warranties with standard or advance-replacement RMA. Not verified for specific Indian vendors.

### Gaps
- No Indian BIS/BEE-mandated minimum warranty for LED luminaires was found. IS 16102 / IS 10322 are BIS safety and performance standards, not warranty mandates (not verified this pass).
- Havells India, Syska and Wipro Lighting India warranty and RMA policies were not retrieved.
- No published NFF rates for LED luminaires, smart meters or routers were found.
- No percentage breakdown of LED field failures by cause was found.

---

### Synthesised recommended flow (for the report writer; inference from the above)

1. **Detection at site:** a "fault reported" event on the installed unit (date of discovery, reporter, symptom, photo, working or dead). The unit stays installed. The 30-day vendor-claim clock starts.
2. **Remove and replace:** one movement that moves the replacement unit from the technician to the site and the failed unit from the site to the technician (removed–suspect), with serial, photo and reason. No opening or repair in the field (warranty void risk).
3. **Carry back:** technician → store, on an internal challan or gate pass; recorded as in-transit custody.
4. **Quarantine:** in the store's quarantine bin, never "available".
5. **Inspect:**
   - outcomes: NFF, confirmed defect (with failure mode), or abuse/surge (not covered);
   - if NFF: release to available after re-test;
   - if confirmed defect: decide.
6. **Decide:**
   - repair in-house (only if allowed by the warranty);
   - RMA to vendor (in warranty, covered failure);
   - paid repair;
   - scrap (out of warranty, surge-damaged, uneconomic).
7. **RMA:**
   - batch claims per vendor per period (failure %, date codes, burn hours, proof of purchase);
   - get an RMA number;
   - dispatch on a Rule 55 delivery challan (e-way bill above ₹50k); the unit's status is "with supplier — RMA n".
8. **Receipt back:**
   - **a repaired unit** (same serial) or **a replacement** (new serial, linked to the original; warranty = the vendor's rule, defaulting to max(remaining, 90 days));
   - free warranty: no GST (Circular 195/2023, 216/2024); charged repair: invoice with GST;
   - if the vendor keeps the defective unit, close the original as "returned to supplier — final".
9. **Incoming inspection → available stock → redeploy:** the unit can now be issued like any other.
10. **Scrap:**
    - an approved write-off record;
    - handover only to a CPCB-registered recycler or refurbisher, or to the producer's take-back;
    - keep the receipt with serials;
    - ITC reversal per a CA.
11. **Exception: direct site → vendor:** only with a vendor RMA, a challan issued from the site, a ledger move site → vendor, photos, and a due date for the replacement.
