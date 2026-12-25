# ConstructFlow – Build Plan

Version 1.7 – 25 December 2026. Based on the confirmed prototype (requirements v2.27, commit dc75324). Status: **approved on 25 December 2026, with the recommended choices**. Steps 1 to 5 are finished; step 6 is prepared (ConstructFlow-Trial-Guide and ConstructFlow-Trial-Comparison) and starts when the hosting is chosen. Photos, documents and backups work with either hosting choice and use private folders until it is chosen. Forgot PIN links still need an SMS, WhatsApp or email service, chosen with the hosting.

## 1. The plan in short

- **Keep the confirmed app.** The screens, design and Malayalam text stay as they are. All changes to records already go through one small part of the code, so that part is replaced and the screens are not rebuilt.
- **Add what is missing behind it:** a server with a MySQL database, secure login, real sync, private storage for photos and documents, and backups.
- **Use the same technology as the Club app** for the server (Next.js, Prisma, MySQL), so both projects can be looked after in the same way.
- **Seven steps.** Each one ends with something you can check. Your real records go in only at step 6, after backup and restore have been proven.

## 2. Decisions

The recommendations below were approved with the plan. The hosting company (5) and web address (6) still have to be chosen by the step shown.

| No. | Decision | Recommendation | Needed by |
|---|---|---|---|
| 1 | **Correcting mistakes.** A saved expense, material entry, supplier payment or fund receipt cannot be edited or deleted in the prototype. Only daily wages can. | Allow edit and delete with a confirmation, and keep the old value in the Activity log. | Step 1 |
| 2 | **Sites already running.** Your real sites have money received and spent before the app starts. | Enter opening figures once per site: funds received from each person, cost by category, supplier dues and worker advances. Older bills are not typed in one by one. | Step 1 |
| 3 | **Who logs in.** The requirements say owner only. | Owner only at first. Record who made each entry from day one, so staff logins can be added later without rework. | Step 1 |
| 4 | **Hidden screens.** Settings, Workers, Suppliers, Contributors, Materials, Fund utilization and Financial overview are no longer in the menus. | Bring back a small menu. Settings is needed for language, sync status and logout. | Step 1 |
| 5 | **Hosting.** The server, database and files need a paid, business-use home. | Vercel for the app, with a managed MySQL database and private file storage in or near India. The other choice is one rented server that holds everything: a single bill, but someone must maintain it. | Step 6 |
| 6 | **Web address.** | Your own domain name, registered in your name. | Step 7 |

## 3. Build steps

| Step | What is built | Finished when |
|---|---|---|
| **1. Foundation** (finished) | Your prototype kept as a separate demo. Server project, database tables for every record type in section 5 of the requirements, and the money rules moved into one shared file used by both the app and the server. | Automated tests cover every calculation in section 4 of the requirements, and the results match the prototype's sample data. |
| **2. Login and security** (finished) | Owner login with phone number and 4-digit PIN, PIN reset, PIN and fingerprint lock on the phone, logout of a lost phone. | Nothing can be read or saved without a login, and repeated wrong attempts are blocked. |
| **3. Records and real sync** (finished) | Entries saved on the phone first, then sent to the server. The laptop sees them after syncing. Sample data and the fixed demo date are removed. Correcting entries and opening figures are added (decisions 1 and 2). | An entry made offline on the phone appears once, and only once, on the laptop, even when the signal drops halfway. |
| **4. Photos and documents** (finished) | Bills, GPay screenshots, gallery photos and documents uploaded to private storage. They wait on the phone while offline. | Files open on the second device, and a copied link does not open without a login. |
| **5. Reports, alerts and backups** (finished) | Reports and alerts on live data and the real date. Daily backup, export and restore. | Report totals match the server's own totals, and a backup has been restored successfully on a test copy. |
| **6. Trial with one real site** (prepared, waiting for the hosting) | One site used for real, on your phone and laptop, for two weeks, next to your present notebook or Excel. | Funds, supplier dues and wages agree with your own records, and problems found are fixed. |
| **7. Go live** | Remaining sites and opening figures entered, your web address connected, app installed on your devices, short user guide. | All running sites are in the app and the first daily backup has been checked. |

Steps 1 to 3 come first, in that order. Step 4 needs step 3. Step 5 needs steps 3 and 4.

## 4. How the main parts will work

- **Entries made offline:** each entry gets its own unique number on the phone. If the phone sends it twice, the server keeps one copy.
- **Same record changed on two devices:** the later change is kept and the earlier value stays in the Activity log. A deleted entry is marked as deleted, not erased, so it can be brought back.
- **Money:** amounts are stored exactly in paise, and the server checks every entry with the same rules as the app.
- **Storage on the phone:** records move from the small browser storage used by the prototype to the phone's larger app database. An entry leaves the waiting list only after the server confirms it.
- **Design:** the confirmed design does not change. Only the new parts (login, menu, edit and delete, opening figures) get new screens, in the same style.

## 5. Risks

| Risk | How it is handled |
|---|---|
| Wrong totals | Shared rules, automated tests, and the two-week comparison in step 6 |
| Entries lost with poor signal | Offline tests that cut the connection at every stage of saving and sending |
| Phone clears its saved data before syncing (more likely on iPhone if the app is not installed) | Install the app, show clearly how many entries are waiting, and sync whenever the app is open and online |
| Phone lost or stolen | PIN, remote logout, and all synced records safe on the server |
| Client ID papers and phone numbers leaking | Private storage, login for every file, HTTPS only |

## 6. Not included in the first version

Staff logins, SMS or WhatsApp receipts, loan repayment tracking, GST returns, and apps in the Play Store or App Store. ConstructFlow is installed from the browser instead.

## 7. What you need to provide

- Hosting and domain accounts, opened and paid for in your name.
- For the trial site: the budget, opening figures, and the supplier and worker lists.
- An Android phone or iPhone, and the laptop you will really use, for testing.
