# Paperwork for exchanging spare (working) and faulty LED lights between FirsThing's store and a society (India, 2026)

Scenario: FirsThing (BlueStonez Trailblazzer Pvt. Ltd., GSTIN in Uttar Pradesh, Noida). FirsThing owns and maintains the LED lights it runs in housing societies in Delhi NCR under energy-savings agreements. Staff take N working spare lights to a society and bring N faulty ones back. Title never passes to the society, and no separate consideration is charged per exchange.

**Overall caution:** apart from the statutory text of Rule 55 and the GST record rules, most sources here are secondary (ClearTax, TaxGuru, forums, blogs). Every GST conclusion should be confirmed by FirsThing's CA. The three points marked **[CA]** matter most.

## 1. Gate pass: returnable vs non-returnable, standard fields, NCR society gate practice

### Takeaway
No law or standard sets a gate pass format in India. RGP/NRGP (returnable / non-returnable gate pass) is an internal control document, and its fields are a convention drawn from company SOPs and ERP forms. No source found states a statutory or uniform rule for material gate passes at NCR housing societies. Each society sets its own gate rules through its bylaws and security SOP.

### Cited Findings
- **Fields in a government-style form:** description of item, quantity, to whom issued, purpose, and separate Returnable / Non-Returnable tick columns — [IIT Delhi gate pass form](https://sps.iitd.ac.in/Forms/Gate_Pass.pdf) (as summarised in search results).
- **A utility's ERP printouts:** BSPTCL issues separate "Gate pass Returnable" and "Gate pass Non Returnable" forms — [BSPTCL Returnable](https://www.bsptcl.in/ERP/MM/Gate_pass_Returnable.pdf), [BSPTCL Non-Returnable](https://bsptcl.in/ERP/MM/Gate_pass_Non_Returnable.pdf).
- **A simple warehouse pass:** type (returnable for repair / non-returnable / dispose), date, vehicle no., name, item description, admin officer signature, receiver signature — [Scribd gate pass sample](https://www.scribd.com/doc/202484625/Gate-Pass) (user-uploaded template, low authority).
- **SAP-style RGP:** gate no., vehicle no., driver's name, with a pending log for returnable material until it comes back — [Scribd SAP RGP process](https://www.scribd.com/document/476136369/SAP-RGP-PROCESS); [IndiaMART gate pass software listing](https://m.indiamart.com/proddetail/returnable-non-returnable-gate-pass-management-software-22886710048.html?pos=2).
- **Approval chain and register:** NRGP routed indenter → supervisor approval → admin → finance approval → security, with outward non-returnable material entered in an "Outward Non returnable Register" and a copy retained — [Scribd Gatepass SOP](https://www.scribd.com/document/515569720/Gatepass-Mani) (company-specific).
- **One forum claim to discard:** a forum post says GST "renamed gate passes as delivery challans". This is unreliable; the two are different documents — noted in [Frappe forum gate pass thread](https://discuss.frappe.io/t/gate-pass-module/20042).
- **Society gate control is a society rule, not law:** RWAs may set "reasonable security rules, such as gate verification or time restrictions" — [NoBrokerHood](https://www.nobrokerhood.com/blog/can-society-stop-delivery/). Societies keep verified vendor details with entry tracking and digital approvals for service entries — [NoBrokerHood security guide](https://www.nobrokerhood.com/blog/rwa-security-guide-housing-society-india/). Some Gurgaon RWAs issue a physical gate pass to show at security before a truck enters (commercial mover blog, low authority) — [BoxnMove](https://boxnmove.com/blog/rwa-rules-packers-movers-gurgaon).
- **NCR context:** Gautam Buddha Nagar authorities have reminded RWAs that they cannot override government rules (context only) — [ThePrint](https://theprint.in/ground-reports/noida-gurgaon-delhi-ncr-rwa-rules-common-areas-swimming-pool-maintenance/3062038/).

### Inferences
- **Fields observed across the samples:**
  - **Identification:** a serial no. per series, date and time, from location (FirsThing store / society), to location, and a type (returnable / non-returnable).
  - **Items:** a table with item description, model or wattage, quantity, unit serials or asset codes if tracked, and condition (working / faulty).
  - **Movement:** purpose, expected return date (returnable only), vehicle no., and carrier or staff name and phone.
  - **Sign-off:** issued by, authorised by, and received or checked by. On the society side this is the security guard or facility manager, with signature, name, date and the society's stamp.
- **FirsThing's exchange is two-legged on one visit:**
  - working lights in → society (from FirsThing's view, a non-returnable issue to site stock);
  - faulty lights out → FirsThing.

  One document with two tables and two sets of signatures fits this:
  - "Given to society (working)", with quantity and unit codes;
  - "Received from society (faulty)", with quantity and unit codes.

  This is also the shape a society's security desk would check: items in and items out against one pass. The society signs and stamps for both.
- **Making it returnable:** because FirsThing owns both sets, the pass can mark the working lights "returnable — remain property of FirsThing". That protects ownership if a society later disputes title.

### Gaps
- No written gate SOP from any specific NCR society was found (Noida, Greater Noida, Gurugram, Delhi). A sample from a client society's facility manager would settle what their guards expect.
- No standard (BIS or other) for gate pass formats was found. I believe none exists.

## 2. GST: is a delivery challan required (CGST Rule 55)? Contents, copies, and the warranty circular

### Takeaway
Moving FirsThing's own lights to a society site, and bringing faulty ones back, is not a supply: no title passes and no consideration is paid per exchange. The document Rule 55 provides for this is a delivery challan under Rule 55(1)(c), "transportation of goods for reasons other than by way of supply".

Circular 195/07/2023-GST covers warranty replacement where the original goods were sold. It is only an analogy for FirsThing, since FirsThing never sold the lights. Its practical point carries over: no GST is due when no consideration is charged.

### Cited Findings
- **When a challan replaces an invoice:** Rule 55(1) lets a consignor issue a delivery challan instead of an invoice for:
  - (a) liquid gas of unknown quantity;
  - (b) job work;
  - (c) "transportation of goods for reasons other than by way of supply";
  - (d) notified supplies.

  Sources: [CBIC Rule 55](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule55_v1.00.html) (the official page did not load for me — TLS error — so the text was read from [GSTZen Rule 55](https://gstzen.in/a/transportation-of-goods-without-issue-of-invoice-cgst-rule-55.html) and [Teachoo](https://www.teachoo.com/6466/2155/Rule-55-GST---Transportation-of-goods-without-issue-of-invoice/category/Chapter-6-Tax-Invoice--Credit-and-Debit-Notes-Rules-(Rule-46-to-56)/)).
- **Serial number:** at most 16 characters, in one or more series — [GSTZen](https://gstzen.in/a/transportation-of-goods-without-issue-of-invoice-cgst-rule-55.html).
- **Particulars the challan must carry:**
  - (i) date and number;
  - (ii) consignor's name, address and GSTIN;
  - (iii) consignee's name, address and GSTIN/UIN if registered;
  - (iv) HSN code and description;
  - (v) quantity (provisional if not known);
  - (vi) taxable value;
  - (vii) tax rate and amount **only where the transport is for supply to the consignee**;
  - (viii) place of supply for inter-State movement;
  - (ix) signature.

  Source: [GSTZen](https://gstzen.in/a/transportation-of-goods-without-issue-of-invoice-cgst-rule-55.html); same list in [Teachoo](https://www.teachoo.com/6102/1955/Rule-8---Transportation-of-goods-without-issue-of-invoice/category/GST-Revised-Invoice-Rules/).
- **Copies:** Rule 55(2) — "in case of supply of goods", in triplicate: ORIGINAL FOR CONSIGNEE, DUPLICATE FOR TRANSPORTER, TRIPLICATE FOR CONSIGNER — [GSTZen](https://gstzen.in/a/transportation-of-goods-without-issue-of-invoice-cgst-rule-55.html); [ClearTax delivery challan format](https://cleartax.in/s/delivery-challan-format).
- **E-way bill link:** Rule 55(3) — goods moved on a challan must be declared as Rule 138 specifies — [GSTZen](https://gstzen.in/a/transportation-of-goods-without-issue-of-invoice-cgst-rule-55.html).
- **Typical non-supply uses:** branch transfers, goods sent for repair, goods sent to exhibitions — [Petpooja guide](https://blog.petpooja.com/templates-checklist/delivery-challan-format-template/) (secondary).
- **Record-keeping for challans:** Rule 56 requires delivery challans to be recorded, with a register of challans issued and received each tax period — [TaxGuru on Sec 35–36 / Rules 56–58](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html).
- **Goods at other premises:** Rule 56(5)(c) — keep "the complete address of the premises where goods are stored by him", goods in transit included. Rule 56(6): taxable goods found at undeclared locations "without the cover of any valid documents" may have tax determined as if supplied — [TaxGuru](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html).
- **Circular 195/07/2023-GST (17 Jul 2023):**
  - Where the manufacturer replaces parts during warranty "without separately charging any consideration … no further GST is chargeable". Tax is payable only on any additional consideration charged.
  - No ITC reversal is needed, because the original supply's value already included likely warranty cost.
  - It covers distributor and manufacturer variants.
  - It says nothing about which document (invoice or challan) should accompany the replacement goods, or how the defective part returned is treated.

  Sources: [Circular text, GST Council PDF](https://gstcouncil.gov.in/sites/default/files/2024-06/circular-cgst-195.pdf) (read directly); [Taxmann summary](https://www.taxmann.com/post/blog/no-need-to-reverse-itc-by-manufacturer-in-respect-of-free-replacement-parts-or-repair-services/).
- **Follow-up circular:** Circular 216/10/2024 later added clarifications on warranty and extended warranty — [GST Council PDF](https://gstcouncil.gov.in/sites/default/files/2024-09/circular-no-216-10-2024.pdf) (not read in detail).

### Inferences
- **Legal basis is ownership.** FirsThing's case rests on ownership, not warranty. The lights are FirsThing's capital goods / stock used to deliver its savings service, and only physical location changes. So Rule 55(1)(c) is the fitting basis, and Circular 195 is supporting analogy only. **[CA]** Confirm the agreements clearly keep title with FirsThing. If any agreement transfers title to the society, the exchange becomes warranty replacement and Circular 195 applies directly (still no GST if free of charge).
- **Challan with no tax lines.** Field (vii), tax rate and amount, applies only "where the transportation is for supply". A non-supply challan therefore carries HSN, description, quantity and value, but no tax amount. Value can be cost or book value per light.
- **Faulty lights need a challan too.** They are still FirsThing's goods moving from the society site to FirsThing's store, so they also need a delivery challan with FirsThing as consignor. The society is the location, not the owner, and is usually unregistered.
  - **Two legs:** treat this as two challan legs (store→site, site→store), or one document per visit with both legs clearly listed.
  - **Value:** declare the faulty units at a nominal or scrap value. **[CA]** Confirm the value basis.
- **Copies.** Rule 55(2)'s triplicate requirement is worded for "supply of goods". For non-supply movements, practice is still to make three copies (consignee/site, transporter or carrying staff, consignor) or at least two. An app printing ORIGINAL / DUPLICATE / TRIPLICATE costs nothing and avoids argument.
- **Inter-State movement.** Noida (UP) → Delhi or Gurugram (Haryana) is inter-State movement. The challan should show place of supply (or "Not a supply — movement of own goods to customer site") and the destination State.
- **[CA] Spare stock in another State.** Holding spare stock at societies in Delhi/Haryana, outside FirsThing's registered State, may be argued to be a place where goods are stored and may need declaring. Forum and AAR views lean towards registration where a business controls a warehouse in another State: [CAClub forum](https://www.caclubindia.com/forum/out-of-state-additional-place-of-business-611369.asp); [Taxmann on AAR — fixed establishment at site](https://www.taxmann.com/post/blog/gst-registration-required-in-site-state-for-fixed-establishment-aar/). This is unsettled for a small spare stock held in a customer's custody, and needs a CA's view. At minimum, Rule 56(5)(c) points to keeping a per-society stock register with addresses.

### Gaps
- The official CBIC Rule 55 page could not be fetched (certificate error). Wording is from secondary reproductions that agree with one another.
- No source addresses returning a defective part from a customer's site to the owner where the customer is unregistered.
- Circular 216/10/2024 was not read in full.

## 3. E-way bill: thresholds, intra-State UP and Delhi, inter-State

### Takeaway
- Every registered person "causing movement" of goods worth over ₹50,000 per consignment, including movement not for supply, must generate an e-way bill.
- Thresholds as reported:
  - UP intra-State: ₹50,000;
  - Delhi intra-State: ₹1,00,000;
  - inter-State: ₹50,000.
- An exchange of a handful of LED lights is far below ₹50,000, so a challan alone suffices. A bulk replenishment or installation shipment could cross the threshold.

### Cited Findings
- **Who must generate one:** "every registered person who causes movement of goods (which may not necessarily be on account of supply) of consignment value more than Rs. 50000/-". Non-supply movements must carry a delivery challan — [GST Council e-way bill flyer](https://gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/51_GST_Flyer_Chapter18.pdf); [CBIC e-way bill rules](https://cbic-gst.gov.in/ewaybill-rules.html).
- **Below the threshold:** no restriction on generating one voluntarily — [GST Council flyer](https://gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/51_GST_Flyer_Chapter18.pdf).
- **Consignment value:** the value declared in the invoice, bill of supply or delivery challan; for a challan dispatch, the challan value is used — [GST Council flyer](https://gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/51_GST_Flyer_Chapter18.pdf); [ICMAI slides](https://icmai.in/upload/Taxation/Courses/PPT/GST_16_SR12_0209_24.pdf.filepart).
- **State thresholds:** UP intra-State ₹50,000 (Notification No. 38 dated 11 Apr 2018, later 7 Sep 2018); Delhi intra-State ₹1,00,000, inter-State ₹50,000 — [ClearTax state-wise limits](https://cleartax.in/s/state-wise-threshold-limits-e-way-bills); [Cashfree](https://www.cashfree.com/blog/state-wise-eway-bill-limit/); [IndiaFilings](https://www.indiafilings.com/learn/eway-bill-limit). Secondary sources only.
- **Many consignments in one vehicle — sources conflict:** ClearTax-type summaries say aggregate value in a vehicle over ₹50,000 triggers an e-way bill. Others quote Rule 138(7): a transporter carrying more than ₹50,000 in one conveyance need not generate one if each consignment is under ₹50,000 — [TaxGuru e-way bill analysis](https://taxguru.in/goods-and-service-tax/analysis-eway-bill-gst.html); [ClearTax compliance](https://cleartax.in/s//eway-bill-gst-rules-compliance). Unresolved here.
- **Job-work exception:** for inter-State job work there is reportedly no ₹50,000 floor (Petpooja). This is not relevant to FirsThing, but it shows exceptions exist — [Petpooja](https://blog.petpooja.com/templates-checklist/delivery-challan-format-template/).

### Inferences
- **Routine exchange:** the e-way bill is not triggered for a few lights at ₹ hundreds each. The legal document in the vehicle is the delivery challan, or the combined challan-cum-gate pass.
- **Consignments with no value field cleared:** a Noida → Delhi/Gurugram consignment over ₹50,000, such as a full installation or a large spare-stock top-up, needs an e-way bill. It is inter-State, so Delhi's ₹1 lakh intra-State limit does not apply. The app could warn when a challan's declared value exceeds ₹50,000.
- **[CA] Aggregation:** whether a single visit's working-lights leg and faulty-lights leg aggregate, and how to value faulty units, should be confirmed.

### Gaps
- The current Delhi and UP threshold notifications were not read from primary sources.
- The Rule 138(14) exemption list was not reviewed.

## 4. Can one document serve as both the society's gate pass and the GST delivery challan? Common practice

### Takeaway
No rule forbids a single document holding all Rule 55 particulars plus the gate pass fields and signatures. A "Delivery Challan cum Gate Pass" is commonly seen in Indian business practice. It is valid as a challan as long as every Rule 55(1) particular is present and it is numbered in the challan series.

### Cited Findings
- **The gate pass is not a GST document:** RGP/NRGP is internal, and the forum claim that a gate pass "became" a delivery challan is unreliable. Under GST the delivery challan is the document that matters for movement — [Frappe forum](https://discuss.frappe.io/t/gate-pass-module/20042) (as summarised in search; low authority).
- **What the challan needs:** Rule 55 lists the particulars a challan must contain, and nothing in it bars extra fields (purpose, returnable flag, receiver signature, stamp) — [GSTZen Rule 55](https://gstzen.in/a/transportation-of-goods-without-issue-of-invoice-cgst-rule-55.html).
- **Formats on offer:** ClearTax publishes delivery challan formats meant to be extended with business fields — [ClearTax delivery challan format](https://cleartax.in/s/delivery-challan-format).

### Inferences
- **Recommended design for FirsThing — one numbered document per visit, titled "Delivery Challan cum Gate Pass (Not a supply — FirsThing-owned equipment)".** It would hold:
  - the challan serial (≤16 characters, e.g. `FT/DC/2627/00123`), date and time;
  - consignor FirsThing with its GSTIN and Noida address;
  - consignee/location: society name, address, and GSTIN if any;
  - place / State of destination;
  - Rule 55(1)(c) cited as the reason: "transportation for reasons other than supply — replacement of faulty FirsThing-owned LED fittings";
  - Table A, working lights given: HSN, description, wattage, quantity, unit/asset codes, value per unit, total value;
  - Table B, faulty lights taken back: the same columns, with a nominal value;
  - "No tax charged — not a supply";
  - vehicle no. and carrying staff name and phone;
  - issued by / authorised by with FirsThing signature;
  - received by for the society: guard or FM name, signature, date and time, society stamp;
  - ORIGINAL / DUPLICATE / TRIPLICATE copy markings.

  **[CA]** One open question: whether the return leg needs its own challan number. Separate numbers keep the challan register clean.
- **Where "inferred practice" comes from:** the "commonly seen in Indian business practice" statement above is my inference from general familiarity with Indian practice and the format sites. I found no authoritative source stating what most companies do. Treat it as unverified.

### Gaps
- No primary or authoritative source surveys what Indian service companies use for equipment swaps at client sites.

## 5. Record retention, and whether a scanned signed copy is enough

### Takeaway
GST records must be kept for at least 72 months from the due date of the annual return for the year, and longer while proceedings are pending. Electronic records are allowed. The rules require them to be authenticated by digital signature, backed up, and producible in hard copy or readable electronic form.

A scanned signed challan, stored with backup, plus the system's own record of the challan, is generally workable. Whether a plain scan meets "authenticated by means of a digital signature" is not settled. **[CA]**

### Cited Findings
- **Electronic form allowed:** Sec. 35(1) — records "may also be kept and maintained in electronic form" — [TaxGuru](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html).
- **Retention period:** Sec. 36 — at least 72 months from the due date of the annual return for the year. Where an appeal, revision, proceeding or investigation is pending, keep them until 1 year after its final disposal, or the 72 months, whichever is later — [TaxGuru](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html); [CAClub](https://www.caclubindia.com/articles/how-long-must-you-keep-your-books-of-accounts-under-gst-54470.asp); [India Code CGST Act](https://www.indiacode.nic.in/indiacode/bitstream/123456789/15689/1/A2017-12.pdf).
- **Digital signature:** Rule 56(15) — electronic records "shall be authenticated by means of a digital signature" — [TaxGuru](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html); [CBIC Rule 56](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter7/rule56_v1.00.html).
- **Backup:** Rule 57(1) — "proper electronic back-up of records shall be maintained and preserved" — [TaxGuru](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html).
- **Production on demand:** Rule 57(2)–(3) — records produced on demand "in hard copy or in any electronically readable format", with file details, passwords and a printed sample if asked — [TaxGuru](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html).
- **Access:** Rule 56(16) — digital records must be accessible at every related place of business — [TaxGuru](https://taxguru.in/goods-and-service-tax/accounts-records-maintained-gst-sec-35-36-rules-56-58-cgst-act.html).

### Inferences
- **Retention in the app:** keep each challan-cum-gate-pass record and its signed scan for at least 72 months from the due date of the annual return for that financial year, which works out to roughly 7½–8 years from the challan date. Do not hard-delete.

  This lines up with the project's existing rules:
  - soft-delete only;
  - the private S3 prefix;
  - the Companies Act's 8-year books retention, which is a separate law not researched here.
- **Strengthening the scan:**
  - keep the app-generated challan (the system record) as the primary record, with the scan as evidence of the society's acknowledgement;
  - store a hash of each scan;
  - back up the bucket (Rule 57(1));
  - keep the society's original paper copy where practical, or note that the original is with the society.
- **[CA]** Whether Rule 56(15)'s "digital signature" requirement for electronic records is met by a scan plus an audit trail, or needs a DSC/e-sign on the generated document.

### Gaps
- Rule 57 and Rule 56(15) were read from TaxGuru's summary, not the official CBIC text.
- No case law or circular on scanned challans was found.
