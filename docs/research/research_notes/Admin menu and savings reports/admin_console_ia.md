# Navigation / IA for multi-site B2B operations back offices

Scope note: ~18 searches/fetches. Primary sources reached: Datadog's 2024 redesign post, IBM Carbon UI shell, NN/g (polyhierarchy, local nav, flat vs deep), Stripe support/docs, Shopify help/blog, ServiceTitan help, Salesforce Trailhead/admin blog, EnergyCAP and Measurabl help centres. Two fetches failed: Shopify Polaris navigation (it redirected to the Polaris API docs) and Atlassian navigation-system (the page came back empty). There are no direct Polaris or Atlassian quotes below.

## 1. Entity-centric vs function-centric navigation: when do mature consoles group by object type, and when by workflow?

### Takeaway
Mature consoles use a hybrid, in which:
- the sidebar's top level is mostly **object/area nouns** (Customers, Orders, Products), or **product/service areas** (Datadog's Infrastructure, APM, Security);
- the parent entity's **detail page** collects that entity's child records across services;
- **cross-entity search** and **recents** replace navigating to a single record.

A customer's many children are rarely given sidebar entries. They live on the customer's page and in function-level lists that can be filtered by customer.

### Cited Findings
- **Datadog.** The April 2024 redesign aimed "to organize features in a way that better reflects how many of our users actually interact with Datadog." The sidebar's middle section is grouped **by product area** (Infrastructure, APM, Digital Experience, Software Delivery, Security). "Core features" (metrics, logs) sit at the bottom, then shared resources and admin/support. Inside each submenu, items are ordered by usage and by relationship. — [Datadog blog: A Closer Look at Our Navigation Redesign](https://datadoghq.com/blog/datadog-navigation-redesign)
- **Datadog's sidebar top** holds search, recently accessed pages (monitors, dashboards, notebooks) and direct links to popular features. The redesign gave more space to favourites. — [Datadog blog](https://datadoghq.com/blog/datadog-navigation-redesign)
- **Shopify** admin sidebar sections are core business objects (orders, products, customers), plus an Analytics area that holds reports. Apps and channels sit lower. — [Shopify Help: Navigating the Shopify admin](https://help.shopify.com/en/manual/shopify-admin/shopify-admin-overview)
- **Shopify's redesign** moved search, notifications and the store picker into the side navigation, which can collapse. The motivation: merchants frequently moved between areas, especially into and out of settings. — [Shopify blog: admin new look](https://www.shopify.com/blog/admin-new-look)
- **Stripe customer detail page.** It is one page for one entity that aggregates its child objects in two columns:
  - the primary column holds "dynamic information, such as the payments, invoices, and subscriptions of the customer";
  - the secondary column holds static details and metadata;
  - common actions ("Create payment, Create invoice") sit in the header.
  — [Stripe support: Updates to the customer detail page](https://support.stripe.com/questions/updates-to-the-customer-detail-page)
- **Stripe Dashboard.** Customers is a first-section sidebar item. A separate Shortcuts area holds pinned and recently visited pages, and a Products section holds tasks per Stripe product (Billing, Connect, etc.). — [Stripe docs: Web Dashboard](https://docs.stripe.com/dashboard)
- **Stripe's May 2024 reorganisation**, as summarised in search results: Billing and Connect moved into a "Products" section, and Reporting sits with Reports. This is unverified, because the fetched support page did not contain this text. — [Stripe support: Dashboard update May 2024](https://support.stripe.com/questions/dashboard-update-may-2024)
- **ServiceTitan** (field-service; the closest analogue to a site-based service business). Customers, service locations, jobs, invoices and estimates are reached through **Global Search**, not sidebar entries. "Go to…" finds screens only, not records, and the nav bar shows the user's favourites. Example workflows in its own docs move between areas (Calls ↔ Dispatch; Accounting ↔ Reports), which shows the left nav is organised by function areas. — [ServiceTitan: Global Navigation](https://help.servicetitan.com/release-hub/docs/use-the-new-global-navigation-to-find-what-you-need-faster); [ServiceTitan: Favorites and Go to…](https://help.servicetitan.com/docs/ee-1631-find-screens-and-customize-your-navigation-with-go-to-and-favorites-md); [ServiceTitan: standard Left Navigation](https://help.servicetitan.com/release-hub/docs/navigate-servicetitan-faster-with-the-standard-left-navigation)
- **Object-oriented UX (OOUX).** It identifies the system's main objects (nouns) before actions. Proponents argue "the content is the navigation… in context", meaning related objects are reached from the parent object rather than from menus. These are secondary sources, not NN/g. — [A List Apart: Object-Oriented UX](https://alistapart.com/article/object-oriented-ux/); [UX Mastery: Object-focused vs Task-focused](https://uxmastery.com/object-focused-vs-task-focused/)

### Inferences
- Consoles converge on three structures:
  - the sidebar = areas of work (nouns or product lines);
  - the entity page = everything about one customer/site;
  - search and recents = jump straight to a record.

  For FirsThing this means:
  - **Societies** is the entity list. Each society's page carries tabs/sections for Lighting, Water, Billing, Visits, Documents and Timeline.
  - **Lighting** and **Water** are cross-society service workspaces: monitoring, meters, devices, uploads.
  - The existing jump-to (⌘K) covers society lookup.
- Datadog's choice to group by product area is a precedent for keeping Lighting and Water as separate service groups. Its "core features feeding the rest at the bottom" also mirrors shared plumbing such as Meters, Device catalog and Monthly uploads.
- Items under "Societies" that are really per-society attributes are better reached from the society page, or demoted, than given top-level sidebar slots. These are Timeline (already per-society), Public pages and Documents. Items that are cross-society lists filtered by status keep a sidebar slot because they are triage queues: Defaulters, Star partners.

### Gaps
- No primary Salesforce/HubSpot/Zendesk/Linear/AWS sidebar IA rationale was retrieved.
- No source gives quantitative evidence (task success, time) comparing entity-first and function-first sidebars for B2B consoles.

## 2. Group counts, depth, ordering, naming, and hub pages vs sidebar entries

### Takeaway
- **Depth:** keep the sidebar to **two levels**; anything deeper goes into page tabs (IBM Carbon).
- **Grouping:** prefer a moderately flat structure with distinct, recognisable labels (NN/g).
- **Ordering:** order items by usage within groups (Datadog), and put search, recents and favourites at the top.
- **Detail views:** use an entity "hub" page with tabs for that entity's sub-records rather than more sidebar entries.

### Cited Findings
- **IBM Carbon UI shell left panel:**
  - "The left panel does not support three tiers of navigation." Content beyond a sub-menu should go into **tabs within the page**.
  - Use a left panel when there are more than five secondary navigation items, or when users switch often.
  - Links and sub-menus can be mixed. Sub-menus expand with a chevron and push other items down.
  — [Carbon: UI shell left panel usage](https://carbondesignsystem.com/components/UI-shell-left-panel/usage/)
- **NN/g on flat vs deep:**
  - flat hierarchies work with "distinct, recognizable categories";
  - deep hierarchies with few categories per level tend to use generic labels that confuse users;
  - "going too far to either extreme will backfire";
  - grouping related items visually aids scanning without adding levels;
  - validate with card sorting and tree testing.
  (Whitenton, 2013; older but still cited.) — [NN/g: Flat vs. Deep Website Hierarchies](https://www.nngroup.com/articles/flat-vs-deep-hierarchy/)
- **NN/g on local navigation:**
  - global navigation is stable;
  - local navigation is contextual to the current location (siblings and children);
  - local navigation should be noticeable but "should not be more salient than the global navigation";
  - "Visual hierarchy should reflect information hierarchy";
  - vertical local navigation loses content space with each indent level.
  — [NN/g: Local Navigation](https://www.nngroup.com/articles/local-navigation/)
- **Hub-and-spoke.** This is a secondary pattern source, not NN/g. A hub lists sections, and traffic between spokes must go back through the hub. Avoid the pattern where users cross-reference across sections. Combine it with fully connected navigation when cross-section workflows are frequent. More than about 7–9 top-level hub destinations suggests the IA needs a different model. — [Pattern Playground: Hub and spoke](https://pattern-playground.onrender.com/patterns/hub-and-spoke)
- **Salesforce record pages:**
  - practitioners aim for one or two related lists visible per record page, with the rest behind tabs;
  - related lists can be grouped into a few tabs;
  - make **Details** the default tab, because a Related-first layout adds steps to reach the main information.
  — [Salesforce Admins: How to configure Lightning pages](https://admin.salesforce.com/blog/2018/how-to-configure-lightning-pages-that-work-for-your-users) (2018); [Trailhead: restructure page layouts](https://trailhead.salesforce.com/content/learn/modules/accessible-salesforce-customizations/restructure-page-layouts); [Nimble AMS record page design guidelines](https://help.nimbleams.com/help/live/record-page-design-guidelines)
- **Usage-based ordering and recents:** Datadog orders submenu items by usage and relationship, and puts recents and popular features at the top. — [Datadog blog](https://datadoghq.com/blog/datadog-navigation-redesign)

### Inferences
- **Depth.** FirsThing's existing two-level grouped sidebar (CMP-19) matches Carbon's two-tier limit. Per-society sub-sections (Lighting circuits, Water tanks, Pump room, Savings reports) should be **tabs on the society page**, not a third sidebar level.
- **Group count.** The current menu has 3 pinned items plus 10 groups. A hub-style limit of about 7–9 suggests merging overlapping groups. One candidate merges Lighting and Water under one "Energy" or "Services" group, each as a sub-group heading. Carbon caps nesting at two tiers, so this would need flat items or labelled section separators within one group, not nesting.
- **Labels.** "Electricity" vs "Lighting" naming should be consistent, because NN/g warns against generic labels and favours recognisable categories. Pick the word the users use, validated by a quick card sort or tree test.
- **Reports placement.** A society's savings reports belong on its own page ("Details first" logic: the society overview first, then its service tabs).

### Gaps
- No primary Polaris or Atlassian guidance was retrieved (fetch failures), so there are no quotes on group-label conventions from those systems.
- No current NN/g article on admin-console sidebars specifically was found.

## 3. Portfolio / multi-site operations patterns

### Takeaway
Energy and portfolio tools use a **site list → site detail → service/metric tabs** structure. Organisation/portfolio groupings double as **report filters**. Cross-site reports live in a central Reports area driven by filters.

### Cited Findings
- **Measurabl:**
  - per-site analysis follows the path Sites tab → select property → Site Trends tab → choose Electric / Fuel / District / Water;
  - the service (utility) type is a **tab/selector on the site page**, not a separate top-level section.
  — [Measurabl: How to View Site Trends](https://support.measurabl.com/hc/en-us/articles/360035210792-How-to-View-Site-Trends)
- **EnergyCAP:**
  - Sites are parents of meters and spaces and children of Organizations;
  - a site cannot sit under another site;
  - Organizations group sites, restrict user access, and act as filters in reports, bill lists and dashboards.
  — [EnergyCAP: Sites and Meters overview](https://helpcenter.energycap.com/um/overviews/organtizations_overview); [EnergyCAP: Sites overview](https://helpcenter.energycap.com/um/buildings/buildings_overview)
- **EnergyCAP reports:**
  - reports are configured with filters and then downloaded from a central Reports page in the sidebar, with a list of recommended reports;
  - quick reports can also be downloaded directly from the Sites and Meters module.
  — [EnergyCAP: What report to use](https://helpcenter.energycap.com/um/reports/what_report_to_use); [Harvard: Energy Reporting Tools](https://www.energyandfacilities.harvard.edu/energy-reporting-tools)
- **Shopify** includes a store switcher for multi-store merchants; one level up from a site, it scopes the whole admin. — [Shopify Help](https://help.shopify.com/en/manual/shopify-admin/shopify-admin-overview)

### Inferences
- **Society structure.** Society → Lighting circuits / Water (tanks, pump room) → savings reports maps cleanly onto Measurabl's site → utility tab structure. The society page should carry Lighting and Water tabs, each listing its circuits/rooms and their monthly savings reports.
- **Cross-site workspaces.** The Lighting and Water sidebar groups remain cross-site operational workspaces: live monitoring across all circuits, meters, uploads, devices, tanks.
- **Savings reports.** A "Savings reports" library listed by society and circuit fits EnergyCAP's pattern: a central reports page with filters (society, service, circuit, month, status), plus per-site quick access from the site page.

### Gaps
- No public screenshots or documentation of the full sidebar of a multi-site energy-services console (e.g. Schneider EcoStruxure, Brainbox, Metron) were retrieved.

## 4. Where reports and document libraries sit, and how to avoid duplicate entries

### Takeaway
The common pattern is **both**:
- a top-level Reports / Analytics area for cross-entity, filterable views (Shopify Analytics, Stripe Reporting, EnergyCAP Reports, ServiceTitan Reports);
- per-entity access on the entity page.

NN/g's polyhierarchy guidance allows one item to appear in two places when users' mental models genuinely differ, with **one canonical home**, sparingly, and validated by card sorting or tree testing.

### Cited Findings
- **Shopify:** Analytics is the area containing reports (a top-level sidebar section). — [Shopify Help](https://help.shopify.com/en/manual/shopify-admin/shopify-admin-overview)
- **ServiceTitan:** Reports is its own area; an accountant "moves between Accounting and Reports". — [ServiceTitan: standard Left Navigation](https://help.servicetitan.com/release-hub/docs/navigate-servicetitan-faster-with-the-standard-left-navigation)
- **EnergyCAP:** central Reports page plus quick reports in the Sites module (see section 3). — [EnergyCAP](https://helpcenter.energycap.com/um/reports/what_report_to_use)
- **NN/g on polyhierarchy (Laubheimer, May 2018):**
  - polyhierarchy accommodates "multiple mental models that different users have for the natural 'home' of a page";
  - validate with closed card sorting or tree testing, and add a second parent only if users consistently split;
  - don't add every conceivable parent, since it "would swell each menu";
  - for heavy overlap, use **facets** instead;
  - choose one canonical path for breadcrumbs;
  - dropping breadcrumbs works mainly in shallow hierarchies (under 3 levels).
  — [NN/g: Polyhierarchies Improve Findability](https://www.nngroup.com/articles/polyhierarchy/); [NN/g: IA category outliers](https://www.nngroup.com/articles/ia-category-outliers/)

### Inferences
- **A "Savings reports" sidebar entry plus a per-society tab is a sanctioned light polyhierarchy:**
  - one canonical object (the report);
  - two entry points serving two mental models: "by society" when talking to a committee, "all reports this month" when closing the month;
  - the central page uses facets (society, service = lighting/water, circuit, month, published/draft) rather than more menu items.
- **Two cross-site homes for the same artefact.** Monthly close (Billing) already walks report → bill → email per society. A central reports library should link into Monthly close rather than duplicate its publish actions, so there is one place for the act and many places to view.
- **Duplicate sidebar entries to avoid.** Do not list both "Water tanks" under Water and a "Water" tab entry under Societies in the sidebar. The entity tab lives on the society page, and the sidebar keeps only cross-site lists.

### Gaps
- No user-research data from FirsThing's own staff (card sort or tree test) exists to confirm which mental model dominates. A quick closed card sort of the ~40 back-office items with the 5–8 staff users is the method NN/g recommends.
- Primary Polaris and Atlassian guidance on duplicate entries was not retrieved.
