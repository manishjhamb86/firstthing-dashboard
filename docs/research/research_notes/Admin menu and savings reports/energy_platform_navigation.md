# How energy, utility-monitoring and ESCO platforms organise their navigation

Scope: the top-level menus of portfolio energy and utility platforms, how they handle several utilities, and where meters, readings, live monitoring and savings (M&V) reports sit. Researched 2026-12-03.

**Caveat:** most vendors put their user guides behind a login. The best public evidence came from four sources:
- EnergyCAP's Quick Reference PDF (extracted in full);
- IBM Envizi's "Navigating the UI" page;
- Arcadia's Dashboard docs;
- a Spacewell (Dexma) support article, seen only through a search snippet because the page returned 403.

Nothing usable was found for GridPoint, Brainbox AI, Siemens Navigator or Schneider Resource Advisor's actual menu (see Gaps).

## Top-level sections: site-centric or utility-centric?

### Takeaway
Every platform with a documented menu is organised around a **site/place → meter hierarchy plus function-based modules**. The modules cover data, analysis, reports, alerts, savings/M&V, billing and settings. None found has a top-level menu per utility.

### Cited Findings
- **EnergyCAP UtilityManager:**
  - **Modules (verbatim):** Dashboards · Reports ("Report library, report distribution, and Watts AI") · Sites & Meters ("View usage and costs at different levels. Manage organizations, sites, and meters.") · Accounts · Bills · Groups & Benchmarks · Chargebacks · Interval Data · Vendors & Rates · Emissions · Settings — [EnergyCAP Quick Reference (PDF)](https://helpcenter.energycap.com/um/assets/media/EnergyCAP-Quick-Reference.pdf)
  - **"Two views of your data":** physical use tracking ("WHERE ENERGY IS USED – Sites & Meters module": Organization → Site → Meter) is kept separate from financial tracking ("FINANCIALS – Accounts module": Cost Center → Vendor → Account). A meter must be linked to an account before bills can be saved — [EnergyCAP Quick Reference](https://helpcenter.energycap.com/um/assets/media/EnergyCAP-Quick-Reference.pdf)
  - **Who uses which tree:** the facilities tree reflects the physical layout and is "typically used by Building Operations or Energy Management staff". The accounts tree is used by Finance or Accounting. Keeping them separate means a change to financial groupings does not disturb use tracking — [EnergyCAP overview](https://helpcenter.energycap.com/um/overviews/overview_of_everything)
  - **Why meters belong on a site, not an organization:** weather normalisation works only at site level, budget worksheets include only site-attached meters, EUI needs building area, outlier audits skip org-level meters, and ENERGY STAR submissions need site-linked meters — [EnergyCAP Quick Reference](https://helpcenter.energycap.com/um/assets/media/EnergyCAP-Quick-Reference.pdf)
- **IBM Envizi:**
  - **Main menu:** Manage (groups, locations and account grids, plus file upload) · Verify (modules) · Monitor (performance dashboards and open issues) · Optimize (modules) · Report (open or schedule reports, extract reports, PowerReports) · Admin (audit history and similar).
  - **Navigation aids:** global search across group, location, account, report, record, meter and issue; a "Navigator" that browses the organization hierarchy through groups → locations → accounts, with a summary at each level; quick links and recently visited — [IBM Docs: Navigating the UI](https://www.ibm.com/docs/en/SSFJN8P/topics/navigating-the-ui-suite.html)
  - **Large groups:** the knowledge base advises that hierarchy navigation works best below roughly 100 locations per group; above that, go to the group and open a grid of locations, or use search — summarised from search results for [Envizi knowledge base: Organization Hierarchy](https://knowledgebase.envizi.com/home/organization-hierarchy) (not fetched directly).
- **Spacewell Energy (Dexma):** top-level sections reported as Dashboards, Detect, Analyse, M&V, Reports, Alerts, Optimise and Settings. Under Analyse are report types such as Cost and Energy, HVAC regression, Measurement and Verification Projects, Weekly pro report, Thermal bill simulation and Data quality report — [Spacewell support: List of platform functionalities](https://support.spacewell.com/hc/en-001/articles/28356207670812-List-of-platform-functionalities) (page returned 403 to the fetcher; content from the search snippet only — verify).
- **Arcadia Dashboard:**
  - **Data tables:** Meters, Sites, Statements, Accounts, Credentials and Bills.
  - **The January 2024 redesign** (it replaced Console on 4 January 2024) merged Console's Sites and Meters pages into one **Consumption** tab, and Accounts and Statements into one **Cost** tab. Use Consumption for a single meter, a filtered group or a site's meters; use Cost for balances and charges. Linked fields open detail pages — [Arcadia: Differences between Console and Dashboard](https://docs.arcadia.com:443/docs/changes-between-console-and-dashboard); [Arcadia Dashboard user guide](https://docs.arcadia.com/docs/dashboard-user-guide)
- **ENERGY STAR Portfolio Manager:**
  - **Tab layout:** an EPA training deck counts "4 portfolio level tabs and 7 property level tabs" — [WA Commerce: Portfolio Manager 101 (2020)](https://www.commerce.wa.gov/wp-content/uploads/2021/07/Portfolio_Manager_101_August2020.pdf)
  - **Landing page and goals:** the landing page is "MyPortfolio". There are dedicated "Plan & Set Goals" tabs, with a property-level Goals tab for baselines and targets — [EPA: An Overview of Portfolio Manager (2024)](https://www.energystar.gov/sites/default/files/2024-04/An%20Overview%20of%20Portfolio%20Manager%20508C.pdf)
  - **Data entry:** a user clicks a property in MyPortfolio, then the Energy, Water, or Waste & Materials tab — [Reno city guide](https://reno.gov/home/showpublisheddocument/93329/638666689968130000) (via search snippet)
- **SkySpark:**
  - **Automatic navigation:** the Site Spark App automatically builds a navigation tree from site → equipment → point data, so nobody has to build graphics or navigation by hand. Equip View navigates equipment systems — [SkyFoundry Insider June 2018 (PDF)](https://www.SkyFoundry.com/file/299/SkyFoundry-Insider-June-2018---SWIVEL-and-new-Spark-KPI-and-Energy-Apps.pdf); [SkySpark Overview Brochure](https://www.SkyFoundry.com/file/8/SkySpark-Overview-Brochure.pdf)
  - **Map navigation:** added in 2022 and driven by the site's address — [SkyFoundry Insider Aug 2022](https://www.skyfoundry.com/file/516/SkyFoundry-Insider-August-22-SkySpark-Adds-Comprehensive-Map-based-Navigation.pdf)
  - **Data model:** the site/equip/point model follows Project Haystack — same sources.
- **Schneider Resource Advisor:** public material mentions only a projects module "connected to goals and forecasts, assets", personal dashboards, and dashboards for each site. The menu itself is not public — [Resource Advisor overview (SlideShare)](https://www.slideshare.net/roseshaver/resource-advisor-overview)

### Inferences
- The dominant pattern has three layers:
  1. a **portfolio/site hierarchy** as the main object, browsed as a tree or a grid;
  2. **function modules** across it (Data/Monitor/Analyse/Reports/Alerts/M&V/Billing/Settings);
  3. **global search** for jumping to any site or meter.

  For FirsThing this argues for a single "Societies" object whose page holds both lighting and water, with cross-portfolio functions (monitoring, uploads, savings reports) as their own sections. The Societies group should not compete with them.
- EnergyCAP's split between facilities and accounts maps onto FirsThing's split between Societies/Lighting/Water (physical: circuits, meters, pump rooms) and Billing (financial: contracts, invoices, payments). Keeping them as separate sections is consistent with industry practice.
- Arcadia's 2024 merge of Sites + Meters into "Consumption" is the clearest recent product decision found. It suggests meters live **inside** a consumption/monitoring area rather than as an isolated catalogue page.

### Gaps
- No public navigation docs were found for GridPoint, Brainbox AI, Siemens Navigator, Lucid BuildingOS (current version; only 2013–16 marketing material), Wattics (now "EnergyCAP SmartAnalytics"), or Measurabl's in-app menu.
- Envizi's exact hierarchy depth, including where meters sit relative to accounts, is not stated on the page that was fetched.

## How several utilities (electricity, water, gas) are presented

### Takeaway
Utility (commodity) is an **attribute of a meter**, used as a filter or a tab inside the site/property and inside reports. It is not a top-level section. The exception is ENERGY STAR Portfolio Manager, which gives Energy, Water and Waste their own tabs **within a property**.

### Cited Findings
- EnergyCAP: a meter "tracks the use and cost of a specific resource (commodity). Typically placed under a site." Commodity is a property of the meter, not a module — [EnergyCAP Quick Reference](https://helpcenter.energycap.com/um/assets/media/EnergyCAP-Quick-Reference.pdf)
- Portfolio Manager has property-level Energy, Water and Waste & Materials tabs, and a separate Meters tab appears in training decks — [Reno guide](https://reno.gov/home/showpublisheddocument/93329/638666689968130000); [WA Commerce PM101](https://www.commerce.wa.gov/wp-content/uploads/2021/07/Portfolio_Manager_101_August2020.pdf)
- Arcadia's docs show no dedicated water view. A third-party guide says Arcadia's bill data covers "electricity, natural gas, water, sewer, and sanitation", all in the same tables — [Atrius help: Arcadia Bills](https://intercom.help/atrius/en/articles/7950133-arcadia-bills). It is an inference that water sits in the same Meters/Sites tables.
- Measurabl adds energy, water and waste meters to properties, flags missing meter readings, and checks gaps and overlaps through a meter-completeness field per property — summarised from search results on [Measurabl Navigate](https://www.measurabl.com/?p=24990) and [Measurabl property data](https://www.measurabl.com/property-data-solution/) (not fetched; lower confidence).

### Inferences
- The industry norm is site-first with utility as a tab or filter. FirsThing's separate top-level "Lighting" and "Water" groups are an exception to that norm.
- A defensible reason for keeping them anyway: they are separate **service lines and delivery workflows** (retrofit commissioning versus pump-room automation), not merely different commodities on the same meter type.
- Even so, a society's own page should show both utilities as tabs or cards, as Portfolio Manager does inside a property.

### Gaps
- No vendor documentation was found that explains *why* utilities were made tabs rather than sections, and no case study or UX write-up compares the two approaches.

## Where M&V / savings reports, data uploads, live monitoring and device catalogs sit

### Takeaway
Savings/M&V sits either as its own top-level module (Dexma "M&V") or under the site/meter module with its outputs in Reports (EnergyCAP Cost Avoidance). Data uploads sit under "Manage"/"Bills"/"Interval Data" or are tied to the account or meter. Live monitoring sits under a "Monitor"/"Dashboards"/"Detect"/"Alerts" area. No documented equivalent of a device catalog surfaced; reference data such as vendors and rates sits as a configuration-like module.

### Cited Findings
- **EnergyCAP Cost Avoidance (savings/M&V):**
  - **Where it lives:** in the module menu of **Sites and Meters** (formerly "Buildings & Meters"): "Cost Avoidance Calculations", plus settings for existing meters, new-meter defaults and the average-unit-cost range.
  - **How it computes:** the processor builds BATCC, the Baseline Adjusted To Current Conditions; cost avoidance = BATCC cost − actual cost.
  - **Outputs:** they appear in **Reports** — Report-14 Cost Avoidance Summary; a state guide also cites Report-23, Report-24 and Report-08 — [EnergyCAP help: Cost Avoidance calculations](https://helpcenter.energycap.com/um/cost_avoidance/information/calculate_savings); [Cost Avoidance reports](https://helpcenter.energycap.com/um/cost_avoidance/information/cost_avoidance_reports); [report-14](https://helpcenter.energycap.com/um/reports/ssrs/report-14); [TN.gov EnergyCAP Cost Avoidance guide (2023)](https://www.tn.gov/content/dam/tn/environment/energy/documents/energy_EnergyCAP_EnergyProjectsAndCostAvoidanceGuide.pdf)
  - **Timing:** the TN guide notes that savings roll up overnight and appear in reports the next day — same TN source.
- **Dexma/Spacewell:** a top-level "M&V" section, with "Measurement and Verification Projects" also listed as a report type under Analyse — [Spacewell support (snippet)](https://support.spacewell.com/hc/en-001/articles/28356207670812-List-of-platform-functionalities)
- **Wattics/EnergyCAP SmartAnalytics:** an M&V tool that imports meter and non-energy data to build regression models and alerts on threats to savings — [Environment+Energy Leader](https://www.environmentenergyleader.com/articles/11871-wattics-to-launch-new-measurement-and-verification-tool); EnergyCAP lists "expanded measurement and verification options using time-series data, multi-variate regression" — [EnergyCAP energy monitoring](https://energycap.com/energy-monitoring-software/)
- **Rockwell FactoryTalk Energy Manager:** documents M&V Projects under an **Analytics** section of its user guide (URL path `.../analytics/mv-projects.html`) — [Rockwell docs](https://www.rockwellautomation.com/en-us/docs/factorytalk-energy-manager/current/user-guide-ditamap/analytics/mv-projects.html) (page returned 403; placement inferred from the URL path only).
- **Data uploads:** Envizi puts file upload under **Manage** ([IBM Docs](https://www.ibm.com/docs/en/SSFJN8P/topics/navigating-the-ui-suite.html)). EnergyCAP puts bill import and export and batches under **Bills**, and granular data under **Interval Data**, with entry methods Bill Capture, Spreadsheets and Manual ([Quick Reference](https://helpcenter.energycap.com/um/assets/media/EnergyCAP-Quick-Reference.pdf); [overview](https://helpcenter.energycap.com/um/overviews/overview_of_everything)).
- **Live monitoring and alerts:**
  - Envizi: **Monitor** holds performance dashboards and open issues ([IBM Docs](https://www.ibm.com/docs/en/SSFJN8P/topics/navigating-the-ui-suite.html)).
  - Dexma: **Detect** and **Alerts** sections ([Spacewell snippet](https://support.spacewell.com/hc/en-001/articles/28356207670812-List-of-platform-functionalities)).
  - Lucid BuildingOS (older material): alerts sent "whenever buildings are operating outside of their pre-defined norms" ([Lucid brochure](https://www.realcomm.com/filecabinet/ContactMedia/000000/lucid-brochure.pdf), via search summary).
- **Reference data:** EnergyCAP has **Vendors & Rates** as a module of its own, and **Settings** for system configuration and users ([Quick Reference](https://helpcenter.energycap.com/um/assets/media/EnergyCAP-Quick-Reference.pdf)).
- **Benchmarks and goals:** EnergyCAP "Groups & Benchmarks" ranks groups of meters and sites ([Quick Reference](https://helpcenter.energycap.com/um/assets/media/EnergyCAP-Quick-Reference.pdf)). Portfolio Manager has Goals tabs for portfolios and properties ([EPA Overview](https://www.energystar.gov/sites/default/files/2024-04/An%20Overview%20of%20Portfolio%20Manager%20508C.pdf)).

### Inferences
- **Savings reports.** FirsThing's monthly savings reports are bills-adjacent M&V outputs. Placing them in a cross-portfolio "Reports"/"Savings" area (as in EnergyCAP Reports or Dexma M&V), while also showing each society's on its own page, mirrors both patterns.
- **Monitoring vs data.** "Live monitoring" and "Demo monitoring" match the "Monitor/Detect" pattern. "Meters" and "Monthly uploads" match the "Manage / Interval Data / Bills" data-management pattern.
- **Device catalog.** It is reference data, closest to EnergyCAP's "Vendors & Rates" or Settings — a configuration item, not a daily-operations entry.
- **Separate trees.** The facilities-vs-accounts split supports keeping Billing a distinct top-level section from the physical Lighting and Water sections.

### Gaps
- No vendor or catalog equivalent to a "device catalog" (fixture/product types) was found documented. Inventory and asset modules were not covered by these sources.
- Dexma's placement is based only on a search snippet of a 403 page.

## Evidence on what works for operations teams

### Takeaway
There is little direct UX evidence. The available signals point the same way: separate views by audience (operations vs finance), hierarchy navigation for small portfolios plus grids and search for large ones, and merging related object lists into task-based tabs.

### Cited Findings
- EnergyCAP separates the facilities view (operations/energy managers) from the accounts view (finance) explicitly for audience reasons — [EnergyCAP overview](https://helpcenter.energycap.com/um/overviews/overview_of_everything)
- Envizi: hierarchy navigation works best below roughly 100 locations per group; above that, use grids or search — [Envizi KB](https://knowledgebase.envizi.com/home/organization-hierarchy) (via search summary). Global search spans sites, meters, reports and issues — [IBM Docs](https://www.ibm.com/docs/en/SSFJN8P/topics/navigating-the-ui-suite.html)
- Arcadia's 2024 redesign merged object pages (Sites + Meters; Accounts + Statements) into task-oriented Consumption and Cost tabs — [Arcadia docs](https://docs.arcadia.com:443/docs/changes-between-console-and-dashboard)
- SkySpark builds navigation automatically from the site/equip/point model, so engineers do not build menus by hand — [SkyFoundry Insider 2018](https://www.SkyFoundry.com/file/299/SkyFoundry-Insider-June-2018---SWIVEL-and-new-Spark-KPI-and-Energy-Apps.pdf)

### Inferences
- At FirsThing's scale (about 20–200 societies), a societies grid plus jump-to search, which the product already has, matches Envizi's guidance.
- Task-based grouping (Monitoring / Data uploads / Savings reports / Billing) is supported by Arcadia's redesign.

### Gaps
- No published usability studies, G2/Capterra review analyses, or case studies comparing navigation structures for energy platforms were found.
- No source covers ESCO / shared-savings back offices specifically: platforms that both deliver retrofits and bill on verified savings.
