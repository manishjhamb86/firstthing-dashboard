# Device lifecycle states and transitions — what asset-management standards and tools define

Researched 2026-12-24. Scope: serialized physical hardware. Primary sources are preferred. ServiceNow's docs are the most detailed primary source found. The standards (ITIL 4, ISO/IEC 19770, ISO 55000) define lifecycle *processes or stages*, not state machines, and their full texts are paywalled; what they say comes from secondary summaries and is marked as such.

## What states and substates does each framework or tool use? Is "faulty" a substate of in-stock? How is "faulty while deployed" represented?

### Takeaway
- **ServiceNow HAM** is a two-level model: 8 states, each with substates. "Defective" and "Pending repair" are substates of In stock (and Defective also of In transit), not states of their own. **In use** has no defective substate.
- **ServiceNow's CSDM life-cycle model** is the exception: "Defective" is a whole stage, with statuses In Stock or In Transit.
- **The standards** (ITIL 4, ISO/IEC 19770, ISO 55000) give lifecycle stages such as acquire → deploy/operate → maintain → retire/dispose, not named states.
- **No source** shows a "deployed and defective" combination. Faulty units are modelled as back in stock or in transit, and an in-use unit is swapped or returned first.

### Cited Findings

**ServiceNow HAM asset State/Substate (docs, "Set asset states and substates", Brazil release, updated 10 Sep 2026)** — [ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html). The fetch tool paraphrased this page; the names below are as listed on it.

| State | Substates | Meaning |
|---|---|---|
| On order | none | Ordered, not yet received |
| In stock | Available, Reserved, Defective, Pending repair, Pending install, Pending disposal, Pending transfer, Pre-allocated, On hold, Legal hold, Quarantine, Pending fulfillment, Pending certificate, Pending return, Test, End of support, Pending retirement, Pending resale, Pending evaluation | In a stockroom; the substate says whether it is usable |
| In transit | Available, Reserved, Defective, Pending install, Pending disposal, Pending donation, Pre-allocated, Pending resale | Being transported |
| In use | Pending fulfillment, End of support, Pending retirement, none | In service (non-consumables only) |
| In maintenance | none | Being repaired or maintained |
| Retired | Disposed, Pending disposal, Sold, Donated, Vendor credit, Lease return, Obsolete, RMA, Buy out, Pending resale | End of life |
| Missing | Lost, Stolen | Missing or lost |
| Build | none | Bundle assembly only; hardware and consumables don't use it |

Rules on the same page:
- Do not change state values; change substates only where your process supports them.
- The meaning is the State + Substate pair. Example: In stock + Pending disposal = unused, waiting for disposal in the stockroom.
- On order, In maintenance and Build have no substates.
- Set an asset to Retired at end of life. Delete asset records only if they were created in error.
- [ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html)

Other ServiceNow findings:
- **Older out-of-the-box diagram.** ServiceNow's "predefined asset-CI state" infocard PDF lists a shorter set, with numeric state values:
  - On order (2)
  - In stock (6): Available, Reserved, Defective, Pending repair, Pending donation, Pending install, Pending disposal, Pending transfer, Pre-allocated, Pending evaluation, Pending resale
  - In transit (9): Available, Reserved, Defective, Pending install, Pending disposal, Pre-allocated, Pending resale
  - In use (1)
  - In maintenance (3)
  - Retired (7): Disposed, Sold, Donated, Vendor credit, Pending disposal, Lease return, Pending resale
  - Missing (8): Lost, Stolen, Rejected
  - Build (11)

  — [ServiceNow infocard PDF](https://downloads.docs.servicenow.com/resource/enus/infocard/predefined-asset-ci-state.pdf). The substate lists differ between releases; the release docs above are newer.
- **The CI side is a separate field set.** CI Hardware Status values are On Order, In Stock, In Transit, Installed, In maintenance, Retired, Out of Stock, Defective, In Disposition, Pending Install, Pending Repair, Pending Transfer and Stolen. Hardware substatus values include Available, Reserved, Repairable, Disposable, Lost, Sold, Credit, Divested, Donated, Scrapped and Duplicate Error. CI Install Status values are Absent, In Maintenance, In Stock, Installed, On Order, Pending Install, Pending Repair, Retired and Stolen. — [ServiceNow infocard PDF](https://downloads.docs.servicenow.com/resource/enus/infocard/predefined-asset-ci-state.pdf)
  - Note: on the CI, **Defective is a Hardware Status in its own right**, with substatus Repairable or Disposable. On the asset, it is only a substate.
- **Asset-to-CI mapping is logical, not one-to-one.** For example, asset In stock + Pending disposal ↔ CI "In Disposition" with no substatus. The mappings are customisable in `alm_asset_ci_state_mapping`. — [ServiceNow docs: Map asset state and CI hardware status (Zurich)](https://www.servicenow.com/docs/r/zurich/it-asset-management/asset-management/t_CreateAssetandCIHardwareStatusMapping.html)
- **The same substate can sit under several states** — for example, Pending disposal under In stock, In transit and Retired. — [ServiceNow docs](https://www.servicenow.com/docs/r/BgFKZnPHldZ62gGtzQ71Mw/9tTHbu7ERfNHSH1njH0ybw)
- **Pending repair is defined as** "Defective asset is marked for repair by the vendor". A community answer says it is available out of the box only under State = In stock. — [ServiceNow docs](https://www.servicenow.com/docs/r/BgFKZnPHldZ62gGtzQ71Mw/9tTHbu7ERfNHSH1njH0ybw); [community](https://www.servicenow.com/community/ham-forum/how-do-we-define-the-following-substates-in-servicenow/m-p/2589782)

**ServiceNow CSDM life cycle for tangible/physical CIs (Brazil release; replaces the "Hardware" label)** — [ServiceNow docs](https://www.servicenow.com/docs/r/washingtondc/servicenow-platform/common-service-data-model-csdm/csdm-lifecycle-df-tangible-physical.html). This is a *stage → status* model:

| Stage | Statuses |
|---|---|
| Inventory | Available, Reserved, Preallocated, Pending Repair ("in stock but needs fixing first, e.g. manufacturer visit or RMA swap"), Legal Hold, Quarantine |
| Operational | Pending Fulfillment, In Use, In Maintenance ("serviced while still considered operational"), End of Support, Pending Retirement |
| **Defective** | In Stock (stored, awaiting disposition), In Transit (being shipped for return, repair or disposal) |
| Missing | Lost, Stolen |
| End of Life | Pending Disposal, In Transit, Pending Certificate, Disposed, Donated, RMA ("returned to vendor for replacement or warranty repair"), Sold, Vendor Credit, Buyout, Lease Return |
| Other stages | Ideation (Under Evaluation, Pilot); Purchase (On Order, Preallocated); Design (Design, Chartered, Build); Deploy (In Stock, Reserved, Pending Transfer, In Transit, Test); End of Operation, an intermediate stage before end of life (Pending Evaluation, Pending Return, Pending Resale, Pending Donation, On Hold) |

**Freshservice:**
- **Five default states**, verbatim:
  - In Use — "currently being used by somebody in your organization";
  - Missing — "isn't being used but cannot be used since it's missing";
  - In Transit — "has been ordered from a vendor or is being moved";
  - In Stock — "readily available for use";
  - Retired — "too old or isn't functional and has been retired".

  Custom states can be added. There is no defective or repair state by default. — [Freshservice support](https://support.freshservice.com/en/support/solutions/articles/164414-understanding-the-different-asset-states)
- **Lifecycle events are recorded separately** from the state, as dated entries (for example "Purchased", "Deployed") with an end user and notes. — [Freshservice: manage device asset lifecycle](https://support.freshservice.com/support/solutions/articles/50000011901-manage-device-asset-lifecycle)

**Ivanti Neurons for ITAM:**
- **A single required Status field**, which "shows where the asset is in the asset lifecycle". Its values include Assigned, Disposed, Lost, Destroyed, Stolen and Retired.
- **Leaving storage.** Setting Status to Assigned, Disposed, Lost or Destroyed removes the asset from its storage space and from Stock Management.
- **Asset age** (used for depreciation) stops on the date the status changed to Disposed, Lost, Stolen, Retired or Destroyed.
- **Check In / Transfer Stock** move assets between storage spaces.

— [Ivanti docs](https://docs.ivanti.com/neurons-for-itam/help/enu/latest/hardware-assets). The full value list was not on the page.

**Standards (secondary summaries; texts not accessed):**
- **ISO/IEC 19770-1** specifies requirements for an ITAM *management system* and does not prescribe a sequence of lifecycle steps. ISO/IEC TS 19770-10:2025 lists the life-cycle processes attributed to 19770-1: specification, development, acquisition, release, deployment, operation, retirement. Methodologies group and name them differently. — [ISO TS 19770-10 catalogue](https://www.iso.org/standard/86588.html); summary via search results.
- **ITIL 4 ITAM practice.** A secondary summary says the practice guide describes the lifecycle as stages represented by statuses an asset takes on, from planning through disposal. The exact status names were not found. — [InvGate summary](https://blog.invgate.com/5-key-guidance-points-in-the-itil-4-itam-practice); [PeopleCert](https://www.peoplecert.org/browse-certifications/it-governance-and-service-management/ITIL-1/itil-4-practitioner-it-asset-management-3792)
- **ISO 55000:2024** gives the overview, terminology and principles for managing assets across their life cycles. Secondary sources describe the stages variously:
  - acquire/commission, operate/maintain, modify/upgrade, decommission/dispose — [Tractian](https://tractian.com/en/glossary/iso-55000);
  - the IAM "anatomy": Create/Acquire, Utilize, Maintain, Renew/Dispose — [LCE](https://www.lce.com/?p=7954).

  — [ISO 55000](https://www.iso.org/standard/83053.html)

### Inferences
- The industry-standard pattern for serialized hardware is a small set of top-level **location/usage states** (on order, in stock, in transit, in use, in maintenance, missing, retired), with **condition or disposition as a substate**.
- "Faulty" is usually a substate of a non-deployed state (In stock / In transit). A unit that fails at a site is therefore normally recorded as one of:
  - still "In use" until it is swapped or collected, with the fault carried on a ticket or RMA rather than in the state; or
  - moved straight to an In-maintenance / defective state.
- A "faulty at site" combination (in use + defective) would be a local extension. CSDM's "Operational / In Maintenance" ("serviced while still considered operational") is the closest standard match for on-site repair.

### Gaps
- The exact ITIL 4 practice-guide status names, and any ISO/IEC 19770 or ISO 55000 state vocabulary, need the paywalled texts.
- The complete Ivanti and Flexera status lists were not retrieved. Flexera was not searched for lack of budget.
- No source defines how "defective while installed at a customer site" is modelled in ServiceNow HAM, beyond the swap guidance below.

## How is "In transit" / "with a technician" represented?

### Takeaway
"In transit" is a top-level state in both ServiceNow and Freshservice. A technician's or van stock is modelled as a **stockroom** (a "personal stockroom"), not as a state. A unit held by a technician is "In stock" at that person's stockroom.

### Cited Findings
- **ServiceNow transfer orders:**
  - shipment preparation → In stock / Pending transfer;
  - In Transit stage → In transit / Reserved;
  - received → In stock / Available at the destination stockroom.

  — [ServiceNow docs: transfer order line tasks](https://www.servicenow.com/docs/r/pyt4lF0aAin_R6wVyV414Q/Z_youxAwfSiIKMuaEe2g9Q)
- **Personal stockrooms.** Field Service transfer orders auto-fill the From stockroom when the part is in the agent's **personal stockroom** or assignment-group stockroom. Selecting the same personal stockroom as both source and destination is an error. — [ServiceNow FSM: create transfer order](https://www.servicenow.com/docs/r/field-service-management/work-order-management/create-transfer-order.html)
- **Known issue.** A community report says assets stayed In stock when the transfer line reached In transit (HAM Pro instance). This is a forum report, not documented behaviour. — [community](https://www.servicenow.com/community/ham-forum/transfer-order-asset-status/m-p/2978127)
- **Freshservice's In Transit** covers both "ordered from a vendor" and "being moved". — [Freshservice](https://support.freshservice.com/en/support/solutions/articles/164414-understanding-the-different-asset-states)
- **Ivanti** models location as storage spaces (Check In, Transfer Stock), separate from status. — [Ivanti](https://docs.ivanti.com/neurons-for-itam/help/enu/latest/hardware-assets)

### Inferences
- "Issued to a field engineer" maps best to: state In stock (or In transit while being carried), with the location set to the engineer's personal stockroom. Custody is a location fact, not a lifecycle state.
- In transit carries its own condition substates (Available / Reserved / Defective / Pending disposal), so a faulty unit on its way back is "In transit / Defective".

### Gaps
- No ServiceNow document was found that spells out the asset state while a part sits in a technician's van, beyond the personal-stockroom concept.

## How is "sent to vendor for repair / RMA" represented, and where does a repaired unit go on return?

### Takeaway
In ServiceNow:
- a defective unit waits as **In stock / Pending repair**;
- an off-site RMA ships it to the vendor;
- a **repaired** unit returns as **In stock / Available**;
- a unit **replaced** by the vendor is **Retired / Vendor credit**, and the replacement is a new asset record.

On the CSDM side, a unit away for RMA is "End of Life / RMA" or "Defective / In Transit".

### Cited Findings
- **The RMA process.** An Asset RMA Order creates an RMA request, with one line per asset and an Assessment task on each line. Off-site repair creates Shipment, Vendor RMA decision and Receive tasks. On-site repair creates an On-site repair task, which can escalate to off-site. — [ServiceNow docs: RMA (Xanadu)](https://www.servicenow.com/docs/r/xanadu/it-asset-management/hardware-asset-management/return-merchandise-authorization.html)
- **Outcomes (Zurich):**
  - repaired → State/Substate "In stock" / "Available";
  - replaced → the defective asset is retired as "Retired" / "Vendor credit";
  - rejected → it stays "In stock" / "Pending repair", and a new RMA order is needed.

  The page does not state the asset's state during the RMA tasks. — [ServiceNow docs](https://www.servicenow.com/docs/r/1zMxrAxr2iK81FYv03BwFA/atsBKxe6XWzlaY0I6nWoCg)
- **Asset Repair (community).** The out-of-the-box Asset Repair process is for defective or pending-repair assets in a stockroom. Its Troubleshoot task has Repairable / Unrepairable / Redeployable outcomes, and Unrepairable moves the asset to Pending disposal. — [community](https://www.servicenow.com/community/ham-forum/hardware-asset-management/m-p/2858016)
- **Return first (community).** An in-use asset may need a return-to-stockroom step before repair starts. — [community](https://www.servicenow.com/community/ham-forum/best-practice-guidance-for-a-combined-asset-repair-and-asset-rma/m-p/3584733)
- **Loaner workflow (community).** The defective asset is set to In stock_Pending repair for the RMA. — [community](https://www.servicenow.com/community/ham-forum/repair-of-assets-to-be-returned-to-the-users/m-p/2615425)
- **CSDM terms:**
  - Pending Repair (Inventory): "e.g. manufacturer visit or RMA swap";
  - RMA (End of Life): "returned to the vendor for replacement or warranty repair";
  - Vendor Credit: "returned to the vendor for credit instead of replacement".

  — [ServiceNow CSDM](https://www.servicenow.com/docs/r/washingtondc/servicenow-platform/common-service-data-model-csdm/csdm-lifecycle-df-tangible-physical.html)
- **Retired substates in HAM** include both "RMA" and "Vendor credit". — [ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html)

### Inferences
- Pattern: failed → In stock / Defective → In stock / Pending repair → (shipped) In transit / Defective, or a vendor-held status → back:
  - **repaired** → In stock / Available;
  - **swapped** → the old unit Retired / Vendor credit (or RMA), and the new unit created and received into stock.

  For warranty swaps this keeps one serial number per record.
- "In maintenance" (no substate) is the alternative for repair in progress, including on-site repair.

### Gaps
- No primary source gives the asset state while the unit is physically at the vendor, in the off-site RMA flow.

## How are retirement end states modelled? Are they terminal?

### Takeaway
Retirement is a **state (Retired) with disposition substates**: Disposed, Sold, Donated, Vendor credit, Lease return, Obsolete, RMA, Buy out, Pending disposal, Pending resale. **Lost / Stolen sit under a separate state, Missing.** Records are kept rather than deleted. The docs call retirement "end of life" but do not formally lock the state. "Pending …" substates under Retired are by definition not final.

### Cited Findings
- **Retired substates and deletion rule.** The Retired substates are as listed above. "Set an asset to Retired when it reaches end of life; delete asset records only if created in error." — [ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html)
- **Disposed** = "Asset is disposed because it has reached end of life." — [ServiceNow docs](https://www.servicenow.com/docs/r/BgFKZnPHldZ62gGtzQ71Mw/9tTHbu7ERfNHSH1njH0ybw)
- **Retired as a broad state.** A community answer: Retired is a broad state covering several end-of-life steps, and the substates track disposition, including the non-final Pending disposal. — [community](https://www.servicenow.com/community/ham-forum/asset-sub-states-changed-over-time/td-p/3068763)
- **Missing.** Missing = Lost, Stolen (current docs). An older infocard also lists "Rejected". CI Install Status has a separate "Stolen" value. — [ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html); [infocard](https://downloads.docs.servicenow.com/resource/enus/infocard/predefined-asset-ci-state.pdf)
- **CSDM End of Life** separates Pending Disposal, In Transit and **Pending Certificate** ("awaiting documentation of decommissioning or disposal") from the finals Disposed, Donated, Sold, Vendor Credit, Buyout and Lease Return. — [ServiceNow CSDM](https://www.servicenow.com/docs/r/washingtondc/servicenow-platform/common-service-data-model-csdm/csdm-lifecycle-df-tangible-physical.html)
- **Ivanti** treats Disposed, Lost, Stolen, Retired and Destroyed as end points for asset age and depreciation, and removes the asset from storage. — [Ivanti](https://docs.ivanti.com/neurons-for-itam/help/enu/latest/hardware-assets)
- **Practitioner guidance** for retirement: decommission, securely destroy data (NIST SP 800-88), document the disposal method and update the record. — secondary, via search summary ([Xurrent](https://www.xurrent.com/blog/what-is-it-asset-lifecycle-management))

### Inferences
- Disposed (scrapped), Sold, Donated, Vendor credit / returned to supplier and Buy out are effectively terminal.
- Lost / Stolen are kept as a separate state so that a found unit can return to stock. That is a reasonable inference, but no source found states the transition explicitly.
- A "written off" outcome maps to Retired / Disposed, or to Missing / Lost, depending on the cause.

### Gaps
- No primary source states whether ServiceNow blocks transitions out of Retired, or documents a Missing → In stock "found" flow.

## Can a unit go directly from receipt to in use, without passing stock?

### Takeaway
In ServiceNow's documented receiving flow, receipt always lands the unit **In stock** (Available, or Reserved if reserved on the PO), coming from On order / In transit. Deployment to In use is a separate later step. The docs found describe no receive-and-install-in-one path. Freshservice and Ivanti do not appear to enforce a sequence.

### Cited Findings
- **Received assets move from In transit to In stock**, and the stockroom field is updated. A new asset created during receiving is In stock / Available. — [ServiceNow docs: receive an asset](https://www.servicenow.com/docs/r/EdiPWhlSAqBiE0AMK4k9bQ/O5b9d9IX2A~C5cvGOR9yHQ)
- **PO receiving:**
  - a reserved item → In stock / Reserved; otherwise In stock / Available;
  - receiving is available on POs in Ordered or Pending Delivery status;
  - PO-line receiving needs Zurich+, Yokohama P11+ or Xanadu P10+.

  — [ServiceNow community quick-start (links docs)](https://www.servicenow.com/community/ham-articles/quick-start-guide-receive-assets-on-a-purchase-order/ta-p/2990541); [ServiceNow docs: stockroom receiving](https://www.servicenow.com/docs/r/it-asset-management/hardware-asset-management/stockroom-receiving-ham.html)
- **Without HAM Pro (community).** Assets created by "Create hardware assets prior to delivery" sit at On order and are set by hand to In stock / Available. — [community](https://www.servicenow.com/community/ham-forum/how-do-you-receive-assets-when-they-are-created-by-ui-action/m-p/3340744)
- **"Pending install"** exists as a substate of In stock and In transit: allocated to an installation but not yet installed. — [ServiceNow docs](https://www.servicenow.com/docs/r/it-asset-management/asset-management/t_SettingAssetStatesAndSubstates.html)
- **Freshservice** states are freely settable, custom states are allowed, and bulk status updates are supported. — [Freshservice](https://support.freshservice.com/en/support/solutions/articles/164414-understanding-the-different-asset-states)

### Inferences
- The standard shape is On order → (In transit) → In stock / Available or Reserved → In stock or In transit / Pending install → In use.
- Drop-shipping straight to a customer site would normally still be recorded as received (stock or transit) and then installed. "Pending install" or Reserved is the bridge, even if both events happen the same day.

### Gaps
- No source documents an explicit receive-and-install shortcut, or a rule that forbids On order → In use.
- Whether ServiceNow validates the State/Substate pair at the data layer (rather than only through choice-list dependency) was not confirmed. A community thread reports trouble updating substates ([community](https://www.servicenow.com/community/ham-forum/unable-to-update-hardware-asset-substate/td-p/3240621)), but it is not authoritative.
