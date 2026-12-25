# ConstructFlow – Requirements and Functional Specification

Construction Site Management and Financial Tracking (Progressive Web App)

| Item | Detail |
|---|---|
| Product | ConstructFlow – construction site management and financial tracking |
| Document | Software requirements and functional specification |
| Version | 2.35 – covers the working prototype including Changes 1–73, and login, security, records, sync, photos, documents, alerts and backups of the production app |
| Date | 25 December 2026 |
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
- **FR-1.3** The + button opens a compact quick-add menu just above the bottom bar, with small icons and short labels in two columns, in this order: Add Site, Receive Funds, Add Expense, Add Material, **Add Workers**, Wages, Pay Supplier. Add Workers replaces Pay Worker here: it first asks which active site (each listed with its number of workers and location; skipped when there is only one active site), then opens the same Add Workers pop-up as the site page (FR-10.2a). Pay Worker is still available from a worker's page while older wages are due. Reports are opened from the Reports tab in the bottom bar. There is no separate Mark Attendance menu: daily wages are entered from each site's **Wages** screen (FR-10.9).
- **FR-1.4** The notification bell on Home shows the number of alerts (see 3.16). Tapping it opens a panel under the title bar with the first four alerts and **View more**, which opens the full list. The bell, the close button or a tap outside closes the panel.
- **FR-1.5** The More menu lists Materials, Financial overview, Fund utilization, Workers, Suppliers, People (contributors), Activity log, Notifications and Settings.
- **FR-1.6** Every saved entry shows a "Waiting to upload" tag until it is synced, then "Uploaded".
- **FR-1.7 Dropdowns** use 13 px text. Tapping one opens the app's own list from the bottom of the screen (the current choice ticked, a search box for lists longer than eight items) instead of the phone's large built-in list. Keyboard users keep the normal dropdown.
- **FR-1.8 Updates:** when a new version is published, an open app updates itself the next time it is opened or brought back to the screen. If the user is in the middle of a form, a "Tap to update" bar is shown instead, so nothing typed is lost.
- **FR-1.9 Look:** green as the main colour with bright, colour-coded icons (the same colour means the same kind of entry everywhere) on one plain soft mint page background (#EAF5EE), without coloured panels or background gradients, in a compact layout matched to the Club application: text of about 11 to 14 px, fields and buttons about 36 px high, small icons, and the full width of the phone screen. Every form uses the same sizes. All cards share one style: white with rounded corners, a thin line and a soft shadow, the card's heading separated by a thin line, compact padding (about 10 px) and an equal gap of about 9 px between cards. List rows stay about 40 px high so they are easy to tap. The typeface is Plus Jakarta Sans, with Anek Malayalam for Malayalam text.
- **FR-1.10 Forms:** form fields have no placeholder (example) text; labels and short hints say what to enter. Add and edit forms and pop-ups open without any field selected, so the keyboard appears only when the user taps a field.
- **FR-1.11 Logo:** a green rounded tile with one white line that draws a roof and wall, curls into a C and flows out as a wave, around a lit window. The same logo is used on the opening screen, PIN screen, Home title bar, printed reports and the installed app icon. The browser tab icon is a simplified version that stays clear at small sizes.
- **FR-1.7** The Activity log lists entries newest first in the same style as Home (FR-2.6), one card per day with the day's total money in and money out (material purchases are not counted), and a "show more" button.

### 3.2 Home dashboard

- **FR-2.1** Sites are shown at the top as compact white cards, two per row, with no photo or picture. Each card shows a small icon that shows its status (**crane** on yellow for On Going, **pause** on red for Stopped, **house with a tick** on green for Completed), the site name, location and **status**. Completion is not shown here; it is on the Sites list and the site page. Status colours: **On Going yellow, Stopped red, Completed green**. On Going sites come first, then Stopped, then Completed.
- **FR-2.5** Up to ten sites are shown. With more than ten, the last entry becomes "+N more", which opens the Sites list.
- **FR-2.2** Six Quick Actions sit below the sites, three per row, each a white square card with an icon in its own colour and a short label: Add Site, Receive Funds, Add Expense, Add Material, **Add Workers**, **Wages**. Add Workers asks which site, then opens the Add Workers pop-up (as in FR-1.3). Wages (here and in the + menu) first asks which site, listing each active site with its number of workers and whether today's wages are entered, then opens that site's Wages screen. With only one active site it opens that site directly.
- **FR-2.3** Tapping a site opens it.
- **FR-2.4** No summary boxes for total budget or total spend on the Home screen (removed in Change 1).
- **FR-2.6** Recent Activity shows the latest eight entries, grouped by day (Today, Yesterday or the weekday, with the date). Each row has a round coloured icon, what it was and who or what it was for on the left, and the amount with the site name on the right. Money in is green with a plus sign; money out has a minus sign. A material purchase has no sign, because the money goes out with the supplier payment.
- **FR-2.7 Spacing:** Home follows the Club application's dashboard: white cards with rounded corners and a soft shadow, one equal gap between all cards (8 to 12 px depending on the phone width), and each section title followed by a thin divider line across the screen, with about 20 px above the title and 10 px below it.

### 3.3 Sites (projects)

- **FR-3.1** The Sites screen lists sites under On Going, Stopped, Completed and All tabs, each as a compact full-width card with the same status icon as Home (FR-2.1), location, status, completion (%), budget used (%), budget, amount spent, and funds available (profit for completed sites).
- **FR-3.2 Add Site form – project details:** site / project name, site location, **area (sq ft, required, above 0)**, project description / other details, start date, total project budget. The expected end date, with the work completed (%) beside it, and the budget by category are the last two sections of the form, after the client and the documents.
- **FR-3.3 Client details:** a Client dropdown listing existing clients. A + button next to it opens a popup to add a new client (name, phone, address, notes). The new client is selected immediately and their phone and address are filled in. A person already recorded as a partner can also be chosen as a client.
- **FR-3.4** Client phone number, client address and additional client details are shown and editable on the form.
- **FR-3.5 Budget by category (optional, collapsed at the end of the form; open when editing):** the total budget is split into Materials, Labour, Equipment & Transportation and Miscellaneous. A + button adds a custom category (for example "Interior"). Duplicate category names are refused.
- **FR-3.6** If some category amounts are left blank, the remaining budget is shared between them in proportion to their standard shares.
- **FR-3.7** There is no "More details" section. Building type and contract value are not captured, and contract value and "still receivable from client" are not shown on the Overview, P&L or reports. The site's area is shown next to its location (for example "Kottiyam, Kollam · 1,650 sq ft") and on the Overview.
- **FR-3.8 Edit Site** additionally shows the status: On Going, Stopped or Completed. New sites start as On Going (called "active" elsewhere in this document). A Stopped site is left out of the daily wages and Add Workers lists, but its dues are still counted. Marking a site Completed records the completion date, sets completion to 100% and makes its final profit and loss available.
- **FR-3.9 Validation:** name, location, start date and budget are required; site names must be unique; phone numbers must be valid 10-digit Indian mobile numbers.
- **FR-3.10** A site menu offers Edit site, Export site report and Export P&L.
- **FR-3.11** Completion is a percentage from 0 to 100 typed by the user in Add Site or Edit Site. It is not calculated from spending. It is shown on the Sites list and the site page.

### 3.4 Site screen

- **FR-4.1** The title bar shows the site name, location and area (sq ft). The site's own Quick Actions come first, five small green buttons in one row: **Add Expense, Add Income, Add Material, Wages and Equipment**. Each opens with that site already chosen. Equipment opens the expense form with Equipment & Transportation selected. Add Workers for a site is on its Workers tab.
- **FR-4.2** Tabs, directly below the Quick Actions: Overview, **Gallery**, Documents, Expenses, Materials, Funds, Workers, Budget, P&L. Gallery is second, so it is visible on a phone without scrolling the tabs.
- **FR-4.3 Overview:** one compact card with a small status icon beside the site title (location and area under it, status on the right), the completion bar, and two rows of two values: Start Date and Expected Completion; Budget and Amount Spent. Below it: the five latest expenses with Add Expense and a link to the full history, funds and dues, client contact details and the project description. There is no header photo, picture band or chart. The top bar shows "Site Details" here and the site name on the other tabs.
- **FR-4.4** The Documents tab shows the number of documents as a badge.
- **FR-4.5 Photo Gallery:** each site has a separate Gallery tab for its construction photos. Photos can be taken with the camera or uploaded, several at once. They are compressed on the phone (longest side 1600 pixels, about 300 KB or less) and keep their original proportions. The gallery shows them newest first in a compact layout. In the prototype, the four sample sites come with eight or nine captioned, dated sample photos each, showing the stages of the work, which cannot be deleted. A small link below them opens the photo credits.
- **FR-4.6** Tapping a photo opens it full screen, with zoom (pinch, double tap or buttons), swipe or arrows to move between photos, download, share and delete (with confirmation). The phone's Back button closes the photo.

### 3.5 Documents

- **FR-5.1** Documents can be added while creating a site or later from the Documents tab.
- **FR-5.2** Each document has a type: Signed contract, Drawing / plan, Permit / approval, Estimate / quotation, Client ID / KYC, or Other.
- **FR-5.3** Documents can be captured with the phone camera or picked from the gallery or files. Several pages can be added at once. PDF files are accepted as they are (up to 15 MB).
- **FR-5.4 Compression on the phone:** photos are reduced before upload so that small print stays readable:
  - the long edge is limited to 2,000 px and never reduced below 1,600 px;
  - JPEG quality steps down from 82% until the file is about 450 KB;
  - a white background is applied and a small thumbnail is made for the list.
  - Example from testing: a 12-megapixel contract photo went from 2.1 MB to 416 KB (81% smaller) in under one second, with fine print still readable.
- **FR-5.5** Documents are listed as compact rows (small icon, name, type, size, date and upload status) with no large previews. Each document can be viewed full screen (with zoom), downloaded as JPG, downloaded as PDF, shared, printed and deleted (with confirmation).
- **FR-5.6** All documents of a site can be combined into one PDF (A4, portrait or landscape per page) or printed together.

### 3.6 Materials and suppliers

- **FR-6.1 Add Material form:** site, category, material, quantity, rate, total amount, date, supplier, invoice number, vehicle number, invoice / bill photo (camera or upload) and **payment status: Unpaid or Paid**. Only the material and an amount are required; the amount can be typed or come from quantity × rate. Supplier can be left as Not specified. Choosing Paid asks for the payment mode and Whose Fund, and records the supplier payment at the same time. Choosing a category shortens the material list.
- **FR-6.2** Amount is calculated automatically as quantity × rate. The user can overwrite it; a "Use calculated amount" link restores the calculation.
- **FR-6.3** The supplier dropdown has a + button. It opens Add Supplier; after saving, the app returns to the original form with all entered values kept and the new supplier selected. This works on Add Material and Pay Supplier.
- **FR-6.4 Add Supplier:** business name, contact person, phone, address (name, phone and address required), GSTIN, and items supplied. Duplicate names are refused.
- **FR-6.5** The Materials screen, and the Materials tab of each site, show on one page: total purchases, paid and unpaid; **Top Materials** (the five highest by amount); and all receipts with quantity, date, supplier, amount and status (Paid, Part paid or Unpaid), with category filter, search and "show more". There are no charts or material images. Tapping a top material opens its average rate, number of purchases, last purchase, unpaid amount and suppliers in place, and filters the receipts below. A payment made with the entry settles that receipt; other supplier payments settle the oldest receipts first. Save, Cancel and Back from Add Material return to this list, with the site kept.
- **FR-6.6** Each supplier has a ledger: purchases, payments and outstanding amount, by site.
- **FR-6.7 Pay Supplier form:** supplier, site, date, amount, payment mode, reference / cheque number, and Whose Fund (see 3.9).
- **FR-6.8** The material list (cement, M-sand, P-sand, metal 20 mm and 40 mm, TMT steel, bricks, solid blocks, tiles, wood) carries units and a Malayalam name.
- **FR-6.9** The Material dropdown has a + button that adds a new material: name and unit (required), rate per unit, category (Cement, Sand, Metal, Steel, Bricks, Tiles, Wood or Other) and usual supplier. The new material is selected straight away with its unit, rate and supplier filled in. Duplicate names are refused. New materials use the rate entered; built-in materials follow their market rate history. An "Other" filter appears on the Materials screen once a material of that type exists.

### 3.7 Expenses

- **FR-7.1 Add Expense form:** site, expense category, description, date, amount, payment mode, and an optional bill photo (camera or upload).
- **FR-7.2** Categories: Materials, Labour, Equipment & Transportation, Miscellaneous, plus any custom categories. A + button beside the category opens "Add new category"; the new category is selected straight away and is also added to every site's budget categories. Duplicate names are refused.
- **FR-7.3 Equipment & Transportation** shows extra fields in this order: equipment / vehicle (required; for example Tipper lorry, JCB backhoe loader, Concrete mixer & vibrator, Scaffolding), date, amount, **Paid To / Person Name** (required), driver / provider details (vehicle number, phone), and additional details.
- **FR-7.4** Equipment / vehicle and Paid To / Person Name are plain text boxes with no suggestion dropdown. If the equipment typed matches an earlier hire, the last driver or provider used for it is filled in (and can be changed).
- **FR-7.5** Expenses do **not** ask whose fund was used. Every expense is paid from the common project fund. The form shows the funds available and the balance after the expense, and warns when the expense is more than what is available.
- **FR-7.6** Each site's Expenses tab shows the total paid out and an Add Expense button at the top, then the complete history, newest first, with category, date, Paid To and amount. It can be filtered by category and has no charts.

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
- **FR-10.2** The Workers screen lists workers by site. Each worker has a ledger: days, earned, paid, advances, recovered, advance balance and due. Days paid as one total for a group count as days worked; an amount appears on the worker's page only if one was entered for that worker.
- **FR-10.3 Workers tab inside each site** has two separate parts:
  - **Workers on this site:** every worker now assigned to the site, with photo, name, trade, phone and days worked there, and an **Add Workers** button (FR-10.2a). Tapping a worker opens their page;
  - **Daily Wages:** the wage entries of the site, newest first, with working date, number of workers and total, and an **Enter Wages** button (FR-10.9). Tapping an entry opens it for that date.
- **FR-10.7** Workers cannot be added to a completed or stopped site.
- **FR-10.2a Site → Add Workers (from the pool).** A site's **Add Workers** quick action opens a **pop-up** over the site page (no new screen) listing every worker who is not on that site today, so existing workers can be added without retyping them:
  - the heading "Add Workers – <site name>", how many workers are already on the site, and a close (×) button;
  - a **New worker** button at the top for someone not in the list (opens Add Worker with the site fixed);
  - a search box (name or trade);
  - one row per worker with photo, name, trade, daily wage and where they are now: **Free** (green) or **Now at <site>** (orange). Free workers are listed first. Tapping a row ticks it;
  - at the bottom of the pop-up (always visible while the list scrolls): how many are selected, how many will move from another site, and **Cancel** / **Add to site** buttons.
  - Saving closes the pop-up, shows "N workers added to <site>" and adds the ticked workers to the site from today, so they appear on its Wages screen. A worker who was on another site moves: that site's assignment ends yesterday, and their earlier days and wages there are kept. Saving with nobody ticked shows "Select at least one worker to add to this site." Completed sites cannot take new workers (the pop-up says so).
- **FR-10.8** There is no separate attendance form and no Present / Absent buttons. Ticking a worker in a day's wages records that they worked that day.
- **FR-10.9 Daily Wages** is a separate entry, opened from Home, the bottom bar, the + menu or a site. It has:
  - the **site** (already chosen when opened from a site);
  - the **working date**: Today, Yesterday or any earlier date from the calendar, back to the start of the site;
  - **Who worked on this day?** – the workers assigned to the site on that date or now, each with a tick box, plus Select all and Add Workers. A worker already recorded at another site that day is marked;
  - **Total wages paid (₹)** – one amount for all the ticked workers together, and the payment mode;
  - optionally, a **GPay screenshot** for reference, chosen from the phone and compressed. It can be viewed full screen or removed, both here and when the entry is opened again. The payment page shows it, and the site's wages list marks entries that have one;
  - optionally, an amount for each worker. These are not required. If entered, they fill in the total, and they cannot add up to more than it;
  - **Save Wages**. At least one worker and the total are required.
- **FR-10.10** There is one entry per site and working date. It is saved as money paid from the common project fund on that date, so it adds to the site's labour cost and expenses and leaves no wages due. Opening the same site and date again shows the saved entry, which can be changed or deleted (with confirmation). Older wages recorded worker by worker are shown as already recorded and are not changed.

### 3.11 Worker payments

- **FR-11.1 Pay Worker form:** worker, site, type (Wages or Advance), date, amount, amount to recover from the advance, payment mode, description, and Whose Fund.
- **FR-11.2** The form shows the worker's earned, paid, advance balance and wages due, and suggests the amount due.
- **FR-11.3** Pay Worker for wages is offered only while a worker has wages due from older entries. Advances can be given at any time from the worker's page.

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
- funds available for a site that has started are below ₹1,50,000;
- more than ₹50,000 is due to a supplier (every such supplier is listed);
- wages due this week;
- final P&L is ready for a completed site (shown for 30 days after completion);
- entries on this device were not accepted by the server, or have been waiting for more than 2 days (production app);
- no backup was made for more than 2 days (production app).

Alerts are grouped as **Needs attention**, **Payments due** and **Updates**, each with a count; tapping a group heading collapses or opens it. Every alert is a compact row with a coloured icon, the site or supplier, the kind of alert, and the amount or percentage. Budget alerts also show a thin bar. Tapping an alert opens the related screen; a small button on the row goes straight to Daily Wages (Enter), Receive Funds (Add) or Pay Supplier (Pay now).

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
| Worker wages due | Wages earned − wages paid (older worker-by-worker entries only) − advance recovered |
| Worker advance balance | Advances given − advance recovered |
| Accrued cost | Material received + wages earned + expenses |
| Final project cost | Cash paid out + outstanding supplier and worker dues |
| Profit or loss | Client income − final project cost (loans are not income) |
| Budget used | Accrued cost ÷ budget, per category and in total |
| Blank budget categories | Share the remaining budget in proportion to their standard shares (Materials 52%, Labour 34%, Equipment & Transportation 8%, Miscellaneous 6%) |

## 5. Data entities

| Entity | Main fields |
|---|---|
| Site / project | Name, location, area (sq ft), description, start, expected end, actual end, status (on going, stopped or completed), completion (%), budget, category budgets, client, photo |
| Person | Name, role (Owner, Partner, Client, Other), phone, place, address, notes |
| Document | Site, type, name, file (JPEG or PDF), size, thumbnail, pages, date added |
| Budget category | Name (English and Malayalam), colour, standard share; custom categories allowed |
| Material | Name, short name, Malayalam name, group, unit, usual supplier; rate for materials added in the app |
| Supplier | Business name, contact person, phone, address, GSTIN, items supplied |
| Material receipt | Site, supplier (optional), material, date, quantity, rate, amount, invoice no., vehicle no., bill photo; paid status is worked out from payments |
| Worker | Name, trade, daily wage, phone, home town, date joined, photo (optional) |
| Site assignment | Worker, site, from date, to date |
| Attendance | Worker, site, working date, daily wages entry it belongs to, amount for the worker (optional) |
| Receipt (money in) | Site, person, date, amount, type (income or loan / own money), payment mode, reference, note |
| Payment (money out) | Site, kind (expense, supplier, wages, daily wages total, advance), category, date, amount, payment mode, reference, description, supplier or worker, vehicle, paid to, driver details, whose fund, paid by, advance recovered, bill photo or GPay screenshot |
| Activity entry | Date and time, description of the change, sync status |

## 6. Non-functional requirements

- **NFR-1 Offline:** every screen and every entry works without a network. Entries wait in a queue and sync automatically when the network returns.
- **NFR-2 Installable:** valid web app manifest and service worker, so the app installs on Android and desktop and opens without a browser bar.
- **NFR-3 Performance:** screens open in under one second on a mid-range phone; document compression takes about one second per photo.
- **NFR-4 Storage:** documents and site photos are compressed on the phone before upload to save mobile data and server space.
- **NFR-5 Usability:** large touch targets, one-hand use, forms that keep entered data when the user leaves to add a supplier or client, and clear error messages next to each field.
- **NFR-6 Localisation:** all labels in English and Malayalam; Indian rupee and date formats.
- **NFR-7 Accuracy:** all money held as whole rupees (or paise) without rounding errors; screens and reports use the same calculations.
- **NFR-8 Security (production):** PIN lock on the device, secure owner login, HTTPS only, data backed up daily on the server.
- **NFR-9 Browsers:** current Chrome, Edge, Safari and Firefox on Android, iOS, Windows and macOS.

## 7. Screens

| Screen | Purpose |
|---|---|
| Splash and PIN login | Open and unlock the app |
| Home | Sites list, Quick Actions and Recent Activity |
| Sites | All sites, On Going, Stopped and Completed |
| Site – Overview, Gallery, Documents, Expenses, Materials, Funds, Workers, Budget, P&L | Everything about one site |
| Add / Edit Site | Project, client, budget and documents |
| Add Material, Add Expense, Receive Funds, Pay Supplier, Pay Worker | Quick-entry forms |
| Daily Wages (from a site) | Site, working date, who worked, and one total for all of them |
| Add Supplier, Add Worker, Add Person, Add Client (popup), Add Category (popup) | Master records |
| Materials | Purchase totals, Top Materials and all material receipts, for all sites or one site |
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
| Green Valley Homes | Kottiyam, Kollam | G+1 residence | On Going |
| Lakeview Residency | Thevally, Kollam | G+1 residence (4 BHK) | On Going |
| Sree Nilayam Villa | Karunagappally, Kollam | Single-storey villa (3 BHK) | On Going |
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
| 31 | Whole app: compact green-and-white design matched to the Club application (smaller text, icons, cards and spacing) |
| 32 | Home: photo grid replaced by a compact list of sites with a small green icon and the name |
| 33 | Quick Actions: small icons with short labels, three per row |
| 34 | Recent Activity: shorter rows; eight entries on Home |
| 35 | + button opens a compact menu above the bottom bar |
| 36 | Add Site: expected end date and budget by category moved to the end of the form; smaller fields in all forms |
| 37 | More colour: gradient headers and buttons, a colour for each type of action and entry, tinted cards and panels |
| 38 | New typeface: Plus Jakarta Sans, with Anek Malayalam for Malayalam |
| 39 | Home site cards show status, completion percentage and location; colours: On Going yellow, Stopped red, Completed green |
| 40 | New site status Stopped, and completion percentage captured in Add / Edit Site (replaces the removal in Change 13) |
| 41 | Add Material: category, Paid / Unpaid status, optional supplier and invoice, camera or upload for the bill; only material and amount required |
| 42 | Materials: no charts or images; Top Materials open in place; paid status on each receipt; Save and Back return to the list with the site kept |
| 43 | Site page: Quick Actions first (Equipment added, Add Workers moved to Members), compact overview rows, no header photo or chart |
| 44 | Site Photo Gallery with camera, multiple upload, compression and full-screen viewer with zoom |
| 45 | Site documents shown as compact rows without large previews |
| 46 | Expenses: latest five on the site overview, total and Add Expense at the top of the Expenses tab, full history without charts |
| 47 | Entry forms opened from a stopped or completed site keep that site selected |
| 48 | Site tab Members renamed Workers: a plain list of assigned workers, with Add Workers; Present / Absent buttons removed (replaces Change 12) |
| 49 | Daily Wages: tick the workers who worked and enter one total for all of them; an amount per worker is optional (replaces the wage box per worker in Change 24) |
| 50 | Daily Wages: working date is today, yesterday or any earlier date; workers added later can be picked for earlier dates |
| 51 | Daily wages are saved as paid from the common project fund against the site and working date, and appear in the site's expenses |
| 52 | Daily wages entries can be changed or deleted |
| 53 | Daily Wages: a GPay screenshot can be attached for reference |
| 54 | Home site cards: completion percentage and progress bar removed; status kept (replaces part of Change 39) |
| 55 | Recent Activity redesigned: grouped by day, clearer amounts, site name on the right |
| 56 | Site page: Gallery is a separate tab, next to Overview (replaces its place in the Overview, Change 44) |
| 57 | Site cards: a different icon and colour for each status |
| 58 | Forms: placeholder text removed from all fields |
| 59 | Add and edit forms open with the first field to fill in highlighted and selected |
| 60 | New logo, app icons and browser tab icon |
| 61 | More sample photos in every site gallery, with credits on the Photo credits page |
| 62 | Notifications redesigned: grouped by urgency, with amounts and direct action buttons |
| 63 | Bell opens a panel with the first alerts and View more; notification list made compact with smaller text and collapsible groups |
| 64 | Home: white action and site cards, equal gaps, more padding and more space between sections, following the Club application |
| 65 | Home: project cards redesigned with a status-coloured picture band, a white status label and a location pin |
| 66 | Sites list and site Overview: project cards redesigned with the status-coloured picture band; one shared card style on every screen |
| 67 | Home: compact site cards without a picture, more space around section headings; plain backgrounds instead of tints and gradients on every screen |
| 68 | Home: divider line beside each section title, with smaller gaps between sections |
| 69 | Sites list: compact cards without the picture; completion and budget used side by side |
| 70 | Plain soft mint page background (#EAF5EE) on every screen except login and the opening screen |
| 71 | All cards made more compact: smaller padding, rows, icons and gaps on every screen |
| 72 | Forms open without any field selected; the keyboard appears only when a field is tapped (replaces change 59) |
| 73 | Site Details: compact card with a small status icon beside the site title instead of the picture band |

## 10. For the development phase

The prototype proves the screens and rules. The production build must add:

- a server database (MySQL) as the master copy, with real two-way sync between phone and laptop and conflict handling;
- secure owner login and session handling in addition to the device PIN;
- document storage on the server, with documents served only to the logged-in owner;
- daily backups and an export / restore option;
- server-side checks on every entry, matching the rules in section 4;
- automated tests for every calculation in section 4;
- optional for later: staff logins with limited access, SMS or WhatsApp payment receipts, and repayment tracking for loans.

### 10.1 Login and security (production app)

These rules apply to the production app and were built in step 2 of the build plan.

- **SEC-1** The owner logs in with a phone number (10-digit Indian mobile, with or without +91) and a 4-digit PIN. Every server address needs this login, except the login itself, PIN reset and a health check.
- **SEC-2** A device stays logged in for 60 days after its last use.
- **SEC-3** After 5 wrong PINs from one place, login from there is blocked for 15 minutes. After 10 wrong PINs in a row from anywhere, the number is locked for 30 days, or until a new PIN is chosen.
- **SEC-4** A forgotten PIN is replaced through a link that works once, for 30 minutes, or with a new temporary PIN set on the server. All devices must then log in again. How the link is sent (SMS, WhatsApp or email) is chosen with the hosting.
- **SEC-5** The same PIN opens the app on the device, also without internet. The owner can turn on fingerprint or face unlock where the device supports it. Any 4 digits can be chosen, as the owner decided on 25 December 2026. Only the temporary PIN cannot be kept at the first login.
- **SEC-6** After 5 wrong PINs on the lock screen, the phone number and PIN are needed, which requires internet.
- **SEC-7** The app locks after 5 minutes in the background. The open screen, including a half-filled form, is still there after unlocking.
- **SEC-8** Settings lists all logged-in devices. Logging out a lost phone there blocks it at once and removes its records the next time the app on it is online.
- **SEC-9** Changing the PIN logs out all other devices. After a phone is lost, the PIN should be changed as well. Logging out removes the records kept on that device.
- **SEC-10** The menu (☰) button on Home is shown again and opens the Menu screen, which includes Settings. This replaces the hidden menu in FR-1.2.
- **SEC-11** In every form, an error message is shown under the field it is about, and that field is marked in red. All empty required fields are marked at once. The page stays where it is unless the field cannot be seen, and the message goes away when the field is changed.
- **SEC-12** The first PIN is temporary: the last 4 digits of the phone number. It should be replaced at once, because anyone who knows the number could do it first. The app asks for the owner's own PIN at the first login, and nothing opens before it is chosen. The owner's own PIN must be different from the temporary one.
- **SEC-13** The PIN is kept as a readable number in the users table of the database, as the owner decided on 25 December 2026. Whoever can open the database can read the PIN and log in, so the database and its copies must stay private. Backups made by the app do not contain the PIN.

### 10.2 Records and sync (production app)

These rules apply to the production app and were built in step 3 of the build plan. "Reset demo data" (FR-17.4) and the sample data (section 8) are only in the prototype.

- **SYNC-1** Every entry is saved on the device first and then sent to the server. It leaves the waiting list only when the server has confirmed it. An entry that is sent twice is still kept once.
- **SYNC-2** An entry is accepted completely or not at all. A material with its payment and loan, or a day's wages with its workers, always stay together.
- **SYNC-3** If the same record is changed on two devices, the later change is kept. The other change is shown as "Not used" in Recent Activity. Different details of the same site, worker or supplier are both kept.
- **SYNC-4** The server checks every entry with the same rules as the forms. A refused entry stays on the device with its reason in Settings, where it can be tried again or removed. It does not hold up other entries.
- **SYNC-5** Expenses, material entries, funds received, supplier payments and worker payments can be edited and deleted after a confirmation. What was recorded with an entry (payment, loan, recovered advance) follows it.
- **SYNC-6** Recent Activity has a second list, "Edited and deleted", with the old and new values, the date and the person. A deleted entry can be brought back from there.
- **SYNC-7** Opening figures can be entered for a site that was running before the app: funds received from each person, cost by category, supplier dues and worker advances, up to one date. They can be changed later.
- **SYNC-8** Before logout, the app shows how many entries, photos and documents are only on that device and would be lost.
- **SYNC-9** A new account starts with the four budget categories and ten standard materials, and no sites or sample data. The app uses the real date, and dates in the future are refused.
- **SYNC-10** Photos and documents follow the rules in section 10.3.

### 10.3 Photos and documents (production app)

These rules apply to the production app and were built in step 4 of the build plan. The files can be kept in a private folder on the server or in private S3-type storage. The choice is made with the hosting.

- **FILE-1** Bill photos, GPay screenshots, worker photos, gallery photos and documents are saved on the device first and then uploaded. They wait on the device while there is no internet, also when the app is closed.
- **FILE-2** Entries do not wait for their photos. A large file is sent in parts, and after a break only the missing parts are sent.
- **FILE-3** Files are kept in private storage. Every file is checked for a valid login each time it is opened, so a copied link does not open without a login.
- **FILE-4** Small pictures of photos from another device are fetched after a sync. The full photo or document is fetched when it is opened, and then also opens without internet. Each device keeps about 200 MB of uploaded files and removes the oldest ones first. A file that is not uploaded yet is never removed to make room.
- **FILE-5** A small sign shows which files are waiting to upload, and which are not uploaded yet from the other device. Settings and the sync sign at the top count them.
- **FILE-6** A deleted photo or document can be brought back from Recent Activity. The bill photo of an entry is deleted and brought back with the entry.
- **FILE-7** Only photos (saved as JPEG) and PDF files up to 15 MB are accepted. The server checks the content, not only the name.

### 10.4 Backup, export and check of totals (production app)

These rules apply to the production app and were built in step 5 of the build plan. The place where backups are kept is chosen with the hosting. It must not be the same disk as the records.

- **BACK-1** The server makes a backup every night after 2:00. If it was off at that time, the backup is made as soon as it runs again. The owner can also make one with "Back up now".
- **BACK-2** A backup holds every record, the change history, and a copy of every uploaded photo and document. Each new backup file is read back and checked before it counts. PIN codes and logins are never in a backup.
- **BACK-3** Kept are the backups of the past 30 days and the last one of each month for a year. Photo and document copies are kept.
- **BACK-4** The Backup and export screen (in Settings) lists the latest backups. Each can be downloaded by the logged-in owner. The download holds all records, but no photos.
- **BACK-5** "Export to Excel" saves one file with every site, budget, payment, material, wage, person and total. It also works offline.
- **BACK-6** "Check the totals" compares the figures in the reports with totals that the server adds up on its own, and shows any difference.
- **BACK-7** A backup is restored on the server, into an empty database only, so it never writes over records. The restored records and totals are compared with the backup. Afterwards the owner chooses a new PIN, and every device fetches the restored records. Entries that reached the server after that backup must be entered again.
