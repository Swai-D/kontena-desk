# Kontena Desk

Operations management system for a container haulage business in Dar es Salaam: jobs priced from a fixed route-rate card, fleet, drivers, expenses, cash flow, inventory and daily reports.

Built by Odessa Lab Technologies.

## Stack

- Next.js (App Router) + TypeScript
- PostgreSQL + Prisma 7 (`@prisma/adapter-pg`)
- UI: the Dreams ERP Tailwind template's compiled CSS and icon fonts (`public/assets`), rebuilt as React components

## Getting started

```bash
cp .env.example .env          # replace CHANGE_ME with your own password (in both places)
docker compose up -d          # PostgreSQL on :5432 (skip if you already have one)
npm install                   # also runs `prisma generate`
npm run db:migrate            # creates the tables (first time: name it "init")
npm run db:seed               # optional: SAMPLE demo data
npm run dev                   # http://localhost:3000
```

The seed data is invented (customers, plates, prices). Replace the route rates with your real rate card.

## What is in the first release

| Area | Status |
| --- | --- |
| Layout shell: sidebar, top bar, light/dark mode, mobile drawer | Done |
| Dashboard: jobs today, fleet use, revenue vs expenses, alerts, receivables, recent jobs | Done |
| Data model for every module below | Done |
| Jobs, customers, route rates, trucks, staff, attendance, maintenance | Placeholder pages |
| Invoices, payments, expenses, payroll, cash flow, inventory | Placeholder pages |
| The five reports (sales, expenses, inventory, staff daily, daily operations) | Placeholder pages |
| Login and roles | Not started (the `User` table exists) |

## Data model notes

- **Money** is whole Tanzanian shillings in `Int` columns.
- **Job** is the centre of the system. `Job.price` is a snapshot of the route rate when the job is created, so changing the rate card later never rewrites history.
- **RouteRate** is the fixed price for one container move (from, to, 20ft or 40ft). A rate with a `customerId` overrides the general one.
- **Drivers** are paid a fixed salary (`Employee.baseSalary`) plus a per-trip amount (`perTripPay`, snapshotted into `Job.driverTripPay`).
- **Fuel** is bought at stations, so it is an `Expense` with `category = FUEL`, `litres` and `station`. There is no fuel stock.
- **Revenue** on the dashboard counts a job when it is `DELIVERED`. Cash flow is derived from payments in and expenses/payroll out.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Generate the Prisma client and build for production |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run db:migrate` | Create/apply migrations in development |
| `npm run db:deploy` | Apply migrations in production |
| `npm run db:seed` | Load demo data (refuses to run in production) |
| `npm run db:studio` | Browse the database |

## Template note

The template's stylesheet loads the Geist font from Google Fonts, so the first load needs internet access.
