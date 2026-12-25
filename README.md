# ConstructFlow – Construction Site Management (prototype)

A clickable, installable PWA prototype for a construction business owner who runs several sites. It covers:

- **Sites and budgets:** progress, budget vs actual, projected final cost
- **Materials:** receipts by supplier, quantities and rates (cement, M-Sand, P-Sand, metal, steel, bricks, blocks, tiles, wood)
- **Suppliers:** purchases, payments and outstanding dues
- **Workers:** daily attendance, wages, advances and advance recovery
- **Fund utilization:** whose money paid each expense, split across partners, or paid from one person's pocket
- **Income:** client payments (revenue) and partner capital (investment)
- **Reports:** Excel and PDF, plus a final profit and loss statement per project
- **Offline:** offline entry with simulated sync, in English and Malayalam

There is no backend. Sample data for four sites in Kollam district (up to 10 Dec 2026) is generated in the browser from a fixed seed, and anything you add is kept in `localStorage`.

## Run locally

Serve the `prototype/` folder with any static web server, for example:

```bash
npx serve prototype
```

Or open `http://localhost/construction_site_management/prototype/` under XAMPP. Any 4-digit PIN unlocks the app.

## Photo credits

Site and material photos are from Wikimedia Commons, used under their licences (CC BY, CC BY-SA, public domain or GODL-India). The full list with authors and licences is on the in-app **More → Photo credits** screen. Worker and partner portraits are drawn illustrations, not photos of real people.

## Production app

The real app is being built in `web/`. See `web/README.md` and `docs/ConstructFlow-Build-Plan.md`.
