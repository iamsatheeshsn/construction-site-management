# ConstructFlow – Requirements and Functional Specification

Construction Site Management and Financial Tracking (Progressive Web App)

| Item | Detail |
|---|---|
| Product | ConstructFlow – construction site management and financial tracking |
| Document | Software requirements and functional specification |
| Version | 2.5 – covers the working prototype including Changes 1–30 |
| Date | 11 December 2026 |
| Live prototype | https://construction-site-management-two.vercel.app |
| Source code | https://github.com/iamsatheeshsn/construction-site-management |
| Status | Prototype approved for review. Full development to follow. |

## 1. Introduction

### 1.1 Purpose

This document records what ConstructFlow must do. It describes every module, screen, form, rule and calculation shown in the working prototype, so that the development team can build the production application from it and the owner can check that nothing is missing.

### 1.2 Scope

ConstructFlow is one application for a construction business owner who runs several building sites at the same time. It covers:

- sites (projects), their clients, budgets and documents;
- materials received from suppliers, and money owed to and paid to suppliers;
- workers, daily attendance, wages, advances and wage payments;
- money received for each site, both income and loans or the owner's own money;
- expenses, including equipment and transport hire;
- budget monitoring, site reports, and the final profit and loss statement of each project.

### 1.3 Users

| User | Description |
|---|---|
| Owner | The only user. Uses the app on a phone at the site and on a laptop in the office. Enters all records and reads all reports. |
| Partners, clients, workers, suppliers | Recorded in the app as people. They do not log in. |

### 1.4 Definitions

| Term | Meaning |
|---|---|
| Site / Project | One construction job, for example "Green Valley Homes, Kottiyam". Every record belongs to a site. |
| Client Income | Money received from the client for the site. Counted as project income in profit and loss. |
| Loan / own money | Money the owner puts in from personal funds, or a loan from a partner or another person. Recorded separately from income and not counted as profit. |
| Total Amount | Everything received for a site: client income plus loans / own money. |
| Common project fund | The single pool of money for a site. All expenses are paid from it. |
| Whose Fund | For supplier and wage payments: the person whose money paid for it. |
| Paid by | The person who physically handed over the money. Can differ from Whose Fund. |
| Accrued cost | Material received + wages earned + expenses, whether paid yet or not. |
| Outstanding / due | Accrued cost not yet paid, per supplier and per worker. |
| Advance | Money given to a worker before wages are earned. |
| Recovery | Part of an advance deducted from a later wage payment. |

## 2. Overall description

### 2.1 Product type

- A Progressive Web App (PWA): opens in any modern browser, can be installed on the phone's home screen, and works without a network connection.
- Phone-first layout (designed at 375 px wide), also usable on a laptop.
- Bottom navigation: Home, Sites, a central + button, Reports and More.

### 2.2 Key principles

- **Fast entry at the site.** The most common entries (attendance, material receipt, expense) take a few taps. Last-used values are filled in automatically where sensible.
- **Works offline.** Sites often have poor signal. Every entry is saved on the phone first and synced when the network returns.
- **One source of truth for figures.** Every screen and every report uses the same calculations, so totals always agree.
- **Indian conventions.** Amounts in rupees with Indian grouping (₹1,00,000; ₹2.5 L), dates as DD MMM YYYY, 10-digit Indian mobile numbers.
- **Two languages.** English and Malayalam, switchable at any time.

### 2.3 Assumptions and constraints

- One owner account. No staff logins in this version.
- All money is in Indian rupees.
- The prototype keeps data in the browser and simulates sync. The production version needs a server database (see section 10).

## 3. Functional requirements

Requirement IDs are used for tracking during development and testing.

### 3.1 Access and app shell

- **FR-1.1** The app opens with a splash screen, then a 4-digit PIN lock screen. A fingerprint/face button is shown for devices that support it.
- **FR-1.2** Bottom navigation with Home, Sites, + (quick add), Reports and **Wages**. Wages asks which site (as in FR-2.2) and opens its Daily Wages screen. The **More** tab and the **menu (☰) button** on Home are hidden for now (kept in the app, not shown), so the More screen with Materials, Workers, Suppliers, Contributors, Fund utilization, Financial overview, Activity and Settings is not reachable from the menus.
- **FR-1.3** The + button (and Quick Actions → View All on Home) opens a quick-add menu in this order: Add Site, Receive Funds, Add Expense, Add Material, Pay Supplier, **Add Workers**, Wages. Add Workers replaces Pay Worker here: it first asks which active site (each listed with its number of workers and location; skipped when there is only one active site), then opens the same Add Workers pop-up as the site page (FR-10.2a). Pay Worker is still available from a site's Members tab and a worker's page. Reports are opened from the Reports tab in the bottom bar. There is no separate Mark Attendance menu: daily wages are entered from each site's **Wages** screen (FR-10.9).
- **FR-1.4** A notification bell shows alerts (see 3.16), with a count of unread alerts.
- **FR-1.5** The More menu lists Materials, Financial overview, Fund utilization, Workers, Suppliers, People (contributors), Activity log, Notifications and Settings.
- **FR-1.6** Every saved entry shows a "Waiting to upload" tag until it is synced, then "Uploaded".
- **FR-1.7 Dropdowns** use 14 px text. Tapping one opens the app's own list from the bottom of the screen (the current choice ticked, a search box for lists longer than eight items) instead of the phone's large built-in list. Keyboard users keep the normal dropdown.
- **FR-1.8 Updates:** when a new version is published, an open app updates itself the next time it is opened or brought back to the screen. If the user is in the middle of a form, a "Tap to update" bar is shown instead, so nothing typed is lost.
- **FR-1.7** The Activity log lists every change made in the app, newest first, with a "show more" button.

### 3.2 Home dashboard

- **FR-2.1** Projects are shown at the top in a three-column grid of compact cards. Each card has a real photo of the site, the site name, location and status (Active or Completed). Active sites come first.
- **FR-2.5** Up to nine projects are shown. With more than nine, the ninth card becomes "+N more projects", which opens the Sites list.
- **FR-2.2** A single row of six small Quick Actions sits below the projects: Add Site, Receive Funds, Add Expense, Add Material, **Add Workers**, **Wages**. Add Workers asks which site, then opens the Add Workers pop-up (as in FR-1.3). Wages (here and in the + menu) first asks which site, listing each active site with its number of workers and whether today's wages are entered, then opens that site's Wages screen. With only one active site it opens that site directly.
- **FR-2.3** Tapping a project card opens that site.
- **FR-2.4** No summary boxes for total budget or total spend on the Home screen (removed in Change 1).

### 3.3 Sites (projects)

- **FR-3.1** The Sites screen lists sites under Active, Completed and All tabs, each with photo, location, budget used (%), budget, amount spent, and funds available (profit for completed sites).
- **FR-3.2 Add Site form – project details:** site / project name, site location, **area (sq ft, required, above 0)** right after the location, project description / other details, start date, expected end date, total project budget.
- **FR-3.3 Client details:** a Client dropdown listing existing clients. A + button next to it opens a popup to add a new client (name, phone, address, notes). The new client is selected immediately and their phone and address are filled in. A person already recorded as a partner can also be chosen as a client.
- **FR-3.4** Client phone number, client address and additional client details are shown and editable on the form.
- **FR-3.5 Budget by category (optional, collapsed under the budget; open when editing):** the total budget is split into Materials, Labour, Equipment & Transportation and Miscellaneous. A + button adds a custom category (for example "Interior"). Duplicate category names are refused.
- **FR-3.6** If some category amounts are left blank, the remaining budget is shared between them in proportion to their standard shares.
- **FR-3.7** There is no "More details" section. Building type and contract value are not captured, and contract value and "still receivable from client" are not shown on the Overview, P&L or reports. The site's area is shown next to its location (for example "Kottiyam, Kollam · 1,650 sq ft") and on the Overview.
- **FR-3.8 Edit Site** additionally shows the status: Active or Completed. Marking a site Completed records the completion date and makes its final profit and loss available.
- **FR-3.9 Validation:** name, location, start date and budget are required; site names must be unique; phone numbers must be valid 10-digit Indian mobile numbers.
- **FR-3.10** A site menu offers Edit site, Export site report and Export P&L.
- **FR-3.11** Project progress (percentage complete or stage of work) is **not captured** and is not shown anywhere in the application.

### 3.4 Site screen

- **FR-4.1** Each site has a header photo, name, location and area (sq ft), start date, expected (or actual) end date, budget and amount spent, followed by the site's own Quick Actions, five small buttons in one row: **Add Expense, Add Income, Add Material, Add Workers and Wages**. Each opens with that site already chosen.
- **FR-4.2** Tabs: Overview, Documents, Materials, Expenses, Funds, Members, Budget, P&L.
- **FR-4.3 Overview:** budget used, cost to date, funds available, amounts due to suppliers and workers, project description and client contact details.
- **FR-4.4** The Documents tab shows the number of documents as a badge.

### 3.5 Documents

- **FR-5.1** Documents can be added while creating a site or later from the Documents tab.
- **FR-5.2** Each document has a type: Signed contract, Drawing / plan, Permit / approval, Estimate / quotation, Client ID / KYC, or Other.
- **FR-5.3** Documents can be captured with the phone camera or picked from the gallery or files. Several pages can be added at once. PDF files are accepted as they are (up to 15 MB).
- **FR-5.4 Compression on the phone:** photos are reduced before upload so that small print stays readable:
  - the long edge is limited to 2,000 px and never reduced below 1,600 px;
  - JPEG quality steps down from 82% until the file is about 450 KB;
  - a white background is applied and a small thumbnail is made for the list.
  - Example from testing: a 12-megapixel contract photo went from 2.1 MB to 416 KB (81% smaller) in under one second, with fine print still readable.
- **FR-5.5** Each document can be viewed full screen (with zoom), downloaded as JPG, downloaded as PDF, shared, printed and deleted (with confirmation).
- **FR-5.6** All documents of a site can be combined into one PDF (A4, portrait or landscape per page) or printed together.

### 3.6 Materials and suppliers

- **FR-6.1 Add Material form:** site, material, date, quantity, rate, amount, supplier, invoice number, vehicle number, payment mode, and a "Paid now" switch that records the supplier payment at the same time (with Whose Fund).
- **FR-6.2** Amount is calculated automatically as quantity × rate. The user can overwrite it; a "Use calculated amount" link restores the calculation.
- **FR-6.3** The supplier dropdown has a + button. It opens Add Supplier; after saving, the app returns to the original form with all entered values kept and the new supplier selected. This works on Add Material and Pay Supplier.
- **FR-6.4 Add Supplier:** business name, contact person, phone, address (name, phone and address required), GSTIN, and items supplied. Duplicate names are refused.
- **FR-6.5** The Materials screen lists all receipts by site and material group, with search and "show more".
- **FR-6.6** Each supplier has a ledger: purchases, payments and outstanding amount, by site.
- **FR-6.7 Pay Supplier form:** supplier, site, date, amount, payment mode, reference / cheque number, and Whose Fund (see 3.9).
- **FR-6.8** The material list (cement, M-sand, P-sand, metal 20 mm and 40 mm, TMT steel, bricks, solid blocks, tiles, wood) carries units and a Malayalam name.
- **FR-6.9** The Material dropdown has a + button that adds a new material: name, unit, rate per unit (all required), type (Cement, Sand, Metal, Steel, Bricks, Tiles, Wood or Other) and usual supplier. The new material is selected straight away with its unit, rate and supplier filled in. Duplicate names are refused. New materials use the rate entered; built-in materials follow their market rate history. An "Other" filter appears on the Materials screen once a material of that type exists.

### 3.7 Expenses

- **FR-7.1 Add Expense form:** site, expense category, description, date, amount, payment mode, and an optional bill photo.
- **FR-7.2** Categories: Materials, Labour, Equipment & Transportation, Miscellaneous, plus any custom categories. A + button beside the category opens "Add new category"; the new category is selected straight away and is also added to every site's budget categories. Duplicate names are refused.
- **FR-7.3 Equipment & Transportation** shows extra fields in this order: equipment / vehicle (required; for example Tipper lorry, JCB backhoe loader, Concrete mixer & vibrator, Scaffolding), date, amount, **Paid To / Person Name** (required), driver / provider details (vehicle number, phone), and additional details.
- **FR-7.4** Equipment / vehicle and Paid To / Person Name are plain text boxes with no suggestion dropdown. If the equipment typed matches an earlier hire, the last driver or provider used for it is filled in (and can be changed).
- **FR-7.5** Expenses do **not** ask whose fund was used. Every expense is paid from the common project fund. The form shows the funds available and the balance after the expense, and warns when the expense is more than what is available.
- **FR-7.6** The expense list can be filtered by category and period, and shows "Project fund" as the source of each expense.

### 3.8 Receive Funds (income and loans)

- **FR-8.1 Receive Funds form:** site, type, the person the money came from, date, amount, payment mode, reference / UTR, and **Notes** (a multi-line text area, used for both client income and loans).
- **FR-8.2 Type** is one of:
  - **Client Income** (default) – money received from the client. Counted as project income. Only clients are listed, with the site's client selected automatically.
  - **Loan / own money** – the owner's personal money or a loan from a partner or another person. Kept separate from client income. Only non-clients (owner, partners, others) are listed under "Lent by", with the owner selected automatically.
- **FR-8.3** Loans do not ask for an event or a contract. Anything about the loan (purpose, repayment terms, agreement) goes in Notes.
- **FR-8.4** A new person can be added from the form.
- **FR-8.5 Site Funds tab** shows the consolidated **Total Amount** received, split into Client Income and Loans, with the amount spent from the project fund and the balance available. Below it, Client Income and Loans are two separate tabs:
  - **Client Income** (shown by default) lists each client's name and the total amount received from them, and nothing else: no stage notes or other details.
  - **Loans** appears only when tapped. It lists every loan with the lender's name, role and phone, the amount, the notes, the date and the payment mode. No client information is shown here.
  - The tab opens on Client Income each time; after adding a loan it opens on Loans to show the new entry.

### 3.9 Whose Fund (supplier and wage payments)

- **FR-9.1** Supplier payments, wage payments and material "paid now" amounts have a **Whose Fund** field.
- **FR-9.2** Whose Fund is a dropdown of individual names (for example "Shijesh · ₹94,900 available"), showing each person's available balance on that site. The person with the most money available is selected by default; any other person can be chosen.
- **FR-9.3** The old options "One person / Split equally / Custom / Own pocket" are removed.
- **FR-9.4** If the chosen person has less available than the payment, the shortfall is recorded automatically as a Loan / own money receipt from that person. The form explains this before saving.
- **FR-9.5** A separate **Paid by** field records who handed over the money.
- **FR-9.6** The Fund Utilization screen shows, for each site and person, money received, money used and balance, and lets the owner change the Whose Fund of an earlier payment.

### 3.10 Workers, members and attendance

- **FR-10.1 Add Worker:** name, trade, daily wage, phone, home town, the site they are assigned to, and an optional photo (camera or gallery, cropped square and compressed to about 10 KB). A photo can also be added or changed from the worker's page. Workers without a photo show a drawn avatar. Opened from a site's Add Workers screen (New worker), the form shows that site as fixed (no site dropdown), and the new worker is added to that site and appears on its Wages screen.
- **FR-10.2** The Workers screen lists workers by site with days worked, wages earned and dues. Each worker has a ledger: days, earned, salary paid, advances, recovered, advance balance and due.
- **FR-10.3 Members tab inside each site** lists the workers assigned to that site on the chosen day, in a simple list. Each row has:
  - **left:** profile photo and name (with trade);
  - **middle:** Present / Absent buttons;
  - **right:** payment amount for the day (wage when present, ₹0 when absent, daily rate when not marked) and any wages due.
- **FR-10.4** One tap marks a worker present or absent and saves immediately.
- **FR-10.5** The Members tab opens on today. The date can be changed with previous/next arrows or a calendar.
- **FR-10.6** A summary shows the number present, absent and not marked, and the day's total wages. A "Mark all present" button marks everyone not yet marked.
- **FR-10.7** Completed sites show attendance read-only.
- **FR-10.2a Site → Add Workers (from the pool).** A site's **Add Workers** quick action opens a **pop-up** over the site page (no new screen) listing every worker who is not on that site today, so existing workers can be added without retyping them:
  - the heading "Add Workers – <site name>", how many workers are already on the site, and a close (×) button;
  - a **New worker** button at the top for someone not in the list (opens Add Worker with the site fixed);
  - a search box (name or trade);
  - one row per worker with photo, name, trade, daily wage and where they are now: **Free** (green) or **Now at <site>** (orange). Free workers are listed first. Tapping a row ticks it;
  - at the bottom of the pop-up (always visible while the list scrolls): how many are selected, how many will move from another site, and **Cancel** / **Add to site** buttons.
  - Saving closes the pop-up, shows "N workers added to <site>" and adds the ticked workers to the site from today, so they appear on its Wages screen. A worker who was on another site moves: that site's assignment ends yesterday, and their earlier days and wages there are kept. Saving with nobody ticked shows "Select at least one worker to add to this site." Completed sites cannot take new workers (the pop-up says so).
- **FR-10.8** There is no separate Mark Attendance form or menu. All attendance and daily wage entry is done on the site's Wages screen. On the Workers screen, choosing a site shows a "Wages – <site>" button that opens it, and old attendance links open it too.
- **FR-10.9 Site Wages (daily wages).** Open a site → **Wages**. There is no attendance marking on this screen. It shows:
  - the heading "Daily Wages – Site: <site name>", the date (today by default; any day from the site's start to today, or to its completion date) and the number of workers;
  - one row per worker assigned to that site on that date (and only those), with the worker's photo, name, trade and daily wage;
  - a **wage box (₹)** on the right of each row where the amount paid for that day is typed. The box shows the daily wage as a hint and the amount already saved for that day, if any. No worker profile needs to be opened;
  - a total bar that stays above the Save button, showing how many workers have an amount entered and the **total wages for the day**, updated as amounts are typed;
  - **Save Wages**. There is no "Mark all present" button.
- **FR-10.10** Wages are saved by site and date, one entry per worker. Opening the same site and date again shows what was saved, and changes overwrite it. Workers left blank are not saved (clearing an amount that was saved before records ₹0). For days-worked counts, an amount equal to or above the daily wage counts as a full day, a smaller amount as a half day and ₹0 as no day. Saved wages feed the Members tab, worker ledgers, wages due and reports.

### 3.11 Worker payments

- **FR-11.1 Pay Worker form:** worker, site, type (Wages or Advance), date, amount, amount to recover from the advance, payment mode, description, and Whose Fund.
- **FR-11.2** The form shows the worker's earned, paid, advance balance and wages due, and suggests the amount due.
- **FR-11.3** Weekly wages are settled on Saturday; a reminder is shown when wages are due.

### 3.12 Budget monitoring

- **FR-12.1** The Budget tab compares the budget with the actual cost for each category and in total.
- **FR-12.2** Categories over budget are highlighted, with the amount over.
- **FR-12.3** For the whole site the tab shows the estimated budget, cost to date, budget used (%) and the remaining budget, or the amount over budget.
- **FR-12.4** An alert is raised when a site has used 90% or more of its budget, and again when its cost to date is above the budget.

### 3.13 People (contributors)

- **FR-13.1 Add Person:** name, role (Owner, Partner – lends money, Client, Other), phone, place.
- **FR-13.2** Each person has a page showing, for each site, money received from them, money of theirs used, and balance.

### 3.14 Reports and exports

- **FR-14.1** The Reports screen has tabs: Site-wise, Expenses, Profit & Loss and More.
- **FR-14.2 Reports available:**
  - Site financial report – purchases, payments and dues by site;
  - Expenses – where the money went, by category, by month and for any date range, including "Transport – who was paid";
  - Budget vs actual;
  - Material purchases – site-wise and date-wise register;
  - Supplier outstanding;
  - Worker payments – days, wages, advances and dues;
  - Fund utilization – contributions and use by person and site;
  - Monthly cost;
  - Profit & Loss (draft for running sites, final for completed sites).
- **FR-14.3** Every report can be downloaded as **PDF** through the print dialog. The Excel download is hidden for now (kept in the app, not shown).
- **FR-14.4** Reports can be filtered by site and by **date range**. A Date range card sits under the report tabs on every tab (Site-wise, Expenses, Profit & Loss and More):
  - quick choices **All dates** (default), **This Month**, **Last Month** and **This Year**, which fill in the dates;
  - **From** and **To** date boxes for any other range. Typing a date switches to that custom range; if From is after To the two are swapped. Either box can be left empty (from a date onward, or up to a date);
  - the chosen range is shown as text (for example "01 Nov 2026 – 30 Nov 2026") with the note that only entries dated in the range are counted, including dues and balances;
  - every figure, chart and table on the tabs covers only material receipts, wages, payments, advance recoveries and funds received dated in the range. The monthly charts show the months in the range (up to 12). With a range set, the Site-wise tab shows "Cost in this range" and the Profit & Loss heading shows the range;
  - PDF downloads started from Reports (including the reports under More) use the same range. Their title ends with the range and their summary starts with a Period row. Downloads from a site's own page are not filtered.
  - The Expenses tab's old This Month / This Year buttons are replaced by this range.

### 3.15 Final profit and loss

- **FR-15.1** Available for each site; marked final once the site is completed.
- **FR-15.2** Shows estimated budget, income received, loans from partners (to be repaid, not income), cash paid out, outstanding supplier and worker dues, final project cost, and profit or loss.
- **FR-15.3** Shows each person's contribution and how much of it was used.

### 3.16 Notifications

The app raises these alerts automatically:

- a site has used 90% or more of its budget, or its cost to date is above the budget;
- wages are not entered today for a site with workers assigned (tapping it opens that site's Wages screen);
- funds available for a site are below ₹1,50,000;
- large amounts are due to a supplier;
- wages due this week;
- final P&L is ready for a completed site.

Tapping an alert opens the related screen.

### 3.17 Settings

- **FR-17.1** Language: English or Malayalam (മലയാളം).
- **FR-17.2** Offline & sync: a "Work offline" switch, sync status, number of entries waiting, list of waiting entries, and a "Sync now" button.
- **FR-17.3** Install app (add to home screen).
- **FR-17.4** Reset demo data (prototype only).

## 4. Business rules and calculations

| Figure | Rule |
|---|---|
| Material amount | Quantity × rate, unless overwritten by the user |
| Wage for a day | Present = daily wage; half day = half the daily wage; absent = ₹0 |
| Total Amount (site) | Client income + loans / own money |
| Spent from project fund | Sum of all payments out for the site (expenses, supplier payments, wages, advances) |
| Available (site) | Total Amount − spent from project fund |
| Person's balance on a site | Money received from the person − their money used in Whose Fund payments |
| Whose Fund shortfall | Payment − person's available balance; recorded as Loan / own money from that person |
| Supplier outstanding | Material received from the supplier − payments to the supplier |
| Worker wages due | Wages earned − wages paid − advance recovered |
| Worker advance balance | Advances given − advance recovered |
| Accrued cost | Material received + wages earned + expenses |
| Final project cost | Cash paid out + outstanding supplier and worker dues |
| Profit or loss | Client income − final project cost (loans are not income) |
| Budget used | Accrued cost ÷ budget, per category and in total |
| Blank budget categories | Share the remaining budget in proportion to their standard shares (Materials 52%, Labour 34%, Equipment & Transportation 8%, Miscellaneous 6%) |

## 5. Data entities

| Entity | Main fields |
|---|---|
| Site / project | Name, location, area (sq ft), description, start, expected end, actual end, status (active or completed), budget, category budgets, client, photo |
| Person | Name, role (Owner, Partner, Client, Other), phone, place, address, notes |
| Document | Site, type, name, file (JPEG or PDF), size, thumbnail, pages, date added |
| Budget category | Name (English and Malayalam), colour, standard share; custom categories allowed |
| Material | Name, short name, Malayalam name, group, unit, usual supplier; rate for materials added in the app |
| Supplier | Business name, contact person, phone, address, GSTIN, items supplied |
| Material receipt | Site, supplier, material, date, quantity, rate, amount, invoice no., vehicle no. |
| Worker | Name, trade, daily wage, phone, home town, date joined, photo (optional) |
| Site assignment | Worker, site, from date, to date |
| Attendance | Worker, site, date, status (present, half, absent), wage for the day |
| Receipt (money in) | Site, person, date, amount, type (income or loan / own money), payment mode, reference, note |
| Payment (money out) | Site, kind (expense, supplier, wages, advance), category, date, amount, payment mode, reference, description, supplier or worker, vehicle, paid to, driver details, whose fund, paid by, advance recovered, bill photo |
| Activity entry | Date and time, description of the change, sync status |

## 6. Non-functional requirements

- **NFR-1 Offline:** every screen and every entry works without a network. Entries wait in a queue and sync automatically when the network returns.
- **NFR-2 Installable:** valid web app manifest and service worker, so the app installs on Android and desktop and opens without a browser bar.
- **NFR-3 Performance:** screens open in under one second on a mid-range phone; document compression takes about one second per photo.
- **NFR-4 Storage:** documents are compressed on the phone before upload to save mobile data and server space.
- **NFR-5 Usability:** large touch targets, one-hand use, forms that keep entered data when the user leaves to add a supplier or client, and clear error messages next to each field.
- **NFR-6 Localisation:** all labels in English and Malayalam; Indian rupee and date formats.
- **NFR-7 Accuracy:** all money held as whole rupees (or paise) without rounding errors; screens and reports use the same calculations.
- **NFR-8 Security (production):** PIN lock on the device, secure owner login, HTTPS only, data backed up daily on the server.
- **NFR-9 Browsers:** current Chrome, Edge, Safari and Firefox on Android, iOS, Windows and macOS.

## 7. Screens

| Screen | Purpose |
|---|---|
| Splash and PIN login | Open and unlock the app |
| Home | Projects grid and Quick Actions |
| Sites | All sites, Active and Completed |
| Site – Overview, Documents, Materials, Expenses, Funds, Members, Budget, P&L | Everything about one site |
| Add / Edit Site | Project, client, budget and documents |
| Add Material, Add Expense, Receive Funds, Pay Supplier, Pay Worker | Quick-entry forms |
| Daily Wages (from a site) | Wages paid to every worker on the site for one day |
| Add Supplier, Add Worker, Add Person, Add Client (popup), Add Category (popup) | Master records |
| Materials | All material receipts |
| Financial overview | Income and expenses across all sites by period |
| Fund utilization | Money received, used and balance by person and site |
| Workers and worker ledger | Days, wages, advances and dues |
| Suppliers and supplier ledger | Purchases, payments and dues |
| People and person page | Contributions and use by site |
| Payment detail | Full record of one payment |
| Reports | All reports with PDF download |
| Notifications, Activity log, Settings | Alerts, change history and preferences |

## 8. Sample data in the prototype

The prototype is filled with realistic data for four sites in Kollam district, recorded up to 10 December 2026:

| Site | Location | Type | Status |
|---|---|---|---|
| Green Valley Homes | Kottiyam, Kollam | G+1 residence | Active |
| Lakeview Residency | Thevally, Kollam | G+1 residence (4 BHK) | Active |
| Sree Nilayam Villa | Karunagappally, Kollam | Single-storey villa (3 BHK) | Active |
| Hilltop Residence | Kottarakkara, Kollam | G+1 residence | Completed |

It also includes the owner (Shijesh, the signed-in user), three partners, four clients, 18 workers in eight trades, seven local suppliers and ten materials, with matching attendance, material receipts, payments and receipts.

## 9. Change history

| Change | Summary |
|---|---|
| 1 | Home: summary boxes removed; projects moved to the top in a two-column grid with larger photos |
| 2 | Add Site: project and client details, document upload from camera or gallery with on-phone compression, Documents tab with view, download, share and print |
| 3 | Client dropdown with + popup; + for custom budget categories |
| 4 | + next to supplier dropdowns; returns to the form with data kept and the new supplier selected |
| 5 | Material amount = quantity × rate, editable |
| 6 and 7 | One row of five Quick Actions (Add Site, Receive Funds, Add Expense, Add Material, View Reports) on Home and in each site |
| 8 | "Investment" renamed "Loan" |
| 9 | Equipment & Transportation expense fields: vehicle, date, amount, Paid To / Person Name, driver or provider details, additional details |
| 10 | "Whose Fund" label; Custom / Own Pocket replaced by a person dropdown |
| 11 | Expenses use the common project fund; Receive Funds as Income or Loan / own money; consolidated Total Amount |
| 12 | Members / Attendance section in each site with photo, Present / Absent and payment amount |
| 13 | Project progress removed: not captured and not shown; budget monitoring uses cost to date |
| 14 | Home project cards reduced to about half size, three per row, up to nine shown with "+N more" |
| 15 | Client Income and Loans kept separate: clients only for income; loan details and lender shown only when tapped |
| 16 | Dropdowns use smaller text and open the app's own list (with search for long lists) instead of the phone's large list |
| 17 | + buttons to add a new expense category and a new material from their forms |
| 18 | Site quick actions (Add Expense, Add Income, Add Material, Wages); site Wages screen with Present / Half Day / Absent and pay per worker; worker photos |
| 19 | Mark Attendance menu and form removed; attendance and wages are done only from the site's Wages screen |
| 20 | Signed-in owner renamed to Shijesh; Wages replaces View Reports in Home Quick Actions and the + menu |
| 21 | Add Site: area (sq ft) after site location; More details removed (no building type or contract value); budget by category kept as its own optional section |
| 22 | Area (sq ft) required on Add Site; Receive Funds: Event and Contract removed, Notes text area added |
| 23 | Add Expense: suggestion dropdowns removed from Equipment / vehicle and Paid to / person name (plain text boxes) |
| 24 | Daily Wages: attendance buttons and "Mark all present" removed; a wage box per worker; button renamed Save Wages |
| 25 | Site page: "Add Workers" quick action before Wages (adds a worker to that site); smaller quick-action buttons |
| 26 | Site Add Workers opens a pop-up to pick existing workers from the pool (search, tick, Add to site; moves them from another site); New worker kept for someone not in the list |
| 27 | Reports: date range filter (All dates, This Month, Last Month, This Year, or From / To) on every tab and in the downloads |
| 28 | Excel download hidden (PDF only); More tab replaced by Wages in the bottom bar; Home menu (☰) button hidden |
| 29 | Quick Actions (View All / + menu): Pay Worker renamed Add Workers; choose a site first, then the Add Workers pop-up |
| 30 | Home Quick Actions row: Add Workers added just before Wages; six smaller buttons |

## 10. For the development phase

The prototype proves the screens and rules. The production build must add:

- a server database (MySQL) as the master copy, with real two-way sync between phone and laptop and conflict handling;
- secure owner login and session handling in addition to the device PIN;
- document storage on the server, with documents served only to the logged-in owner;
- daily backups and an export / restore option;
- server-side checks on every entry, matching the rules in section 4;
- automated tests for every calculation in section 4;
- optional for later: staff logins with limited access, SMS or WhatsApp payment receipts, and repayment tracking for loans.
