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

On the first visit you land on **/setup** to create the owner account. After that, owners add the rest of the team under **Settings > Users**. `/setup` closes itself once a user exists.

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
| Login, sessions and roles (owner, manager, dispatcher, accountant, store keeper) | Done |
| Settings: my account (change password), users (add, change role, deactivate, reset password) | Done |

## Login and roles

- Email + password. Passwords are hashed with scrypt; sessions are random tokens in an httpOnly cookie, and only the token hash is stored in the database. Sessions last 14 days.
- Every request is checked against the database, so deactivating a user or resetting their password signs them out immediately.
- Failed sign-ins are limited to 5 per email and address per 15 minutes. The counter lives in server memory, so it resets on restart and is per process.
- Roles decide which pages are open and which sidebar items show. The map is in `src/lib/auth/permissions.ts`.

| Role | Can open |
| --- | --- |
| Owner | Everything, including users |
| Manager | Everything except user management |
| Dispatcher | Jobs, customers, rates, trucks, attendance, daily operations and staff reports |
| Accountant | Customers, rates, invoices, payments, expenses, payroll, cash flow, sales and expenses reports |
| Store keeper | Inventory, maintenance, inventory report |

## Help centre

Guides live in `help/<category>/<slug>.md`, each with a small front-matter block (`title`, `summary`, `keywords`, `order`, and `access`, a page path that limits the guide to people who can open that page). They are read from disk, searched in memory and shown at **Help** (`/help`). The **?** icon in the top bar opens the guide for the page you are on: add new pages to `PAGE_GUIDES` in `src/lib/help-pages.ts`. The Dashboard checklist steps point to guides in `src/lib/onboarding.ts`.

When you add, change or remove a page, button, question or message, update the matching guide in the same pull request, using the exact labels from the screen. Run `npm run help:check` to make sure every page has a guide, every link works and no guide is a stub.

## Getting started checklist

New companies see a **Getting started** card at the top of the dashboard: locations, customers, route prices, trucks, staff, driver logins, first job, first invoice, and so on. Steps tick themselves when the work exists in the database, so nobody ticks anything by hand. Each person only sees the steps for pages their role can open. **Dismiss** hides the card for that person only; **Show the getting-started checklist** brings it back. The steps live in `src/lib/onboarding.ts`; add a step there when a new first-time task appears.

## Lock screen (idle lock)

After 15 minutes with no mouse, keyboard, scroll or touch, the app locks itself and shows the lock screen. Locking ends the sign-in on the server, so the person must enter their password again; they come back to the page they were on. The profile menu also has a "Lock screen" button.

- The browser checks the idle time and sends a small heartbeat while the person is active. If the browser never gets to lock (closed laptop), the server ends the session itself after 15 minutes plus a 60 second grace.
- Several open tabs lock together.
- Set `IDLE_LOCK_SECONDS` (at least 10) to change the time. Leave it empty for 15 minutes.
- Unsaved typing in a half-filled form is lost when the screen locks.

## AI assistant settings

Owners choose the AI provider and model in **Settings > AI Assistant**. API keys are stored encrypted (AES-256-GCM) in the database; the unlock secret is the `AI_KEY_SECRET` environment variable (at least 32 random characters, e.g. `openssl rand -base64 36`). **Add it to Railway Variables before saving a key.** Without it the page refuses to save a key. If the secret is changed later, saved keys can no longer be read and must be pasted again. For tests, `AI_BASE_<PROVIDER>` (e.g. `AI_BASE_OPENAI`) points a provider at a mock server. 

### AI Advisor (chat)

People open **AI Advisor** in the sidebar and ask questions. The model calls read-only tools (`src/lib/ai/tools.ts`) to read the company's data. Every tool belongs to one app page and is offered only to roles that `canAccess` that page; the server re-checks this when a tool is run, so a model asking for a forbidden tool gets a refusal. Tool results never include phone numbers, emails, tax numbers or licence numbers. Conversations are saved per person (`AiConversation`, `AiMessage`) and are only ever read or deleted with the owner's own user id. Only questions and answers are stored, never the tool data. Adding a tool: add it to `TOOLS`, give it a page `path`, and add its label to `TOOL_LABELS`.

## Data model notes

- **Money** is whole Tanzanian shillings in `Int` columns.
- **Job** is the centre of the system. `Job.price` is a snapshot of the route rate when the job is created, so changing the rate card later never rewrites history.
- **RouteRate** is the fixed price for one container move (from, to, 20ft or 40ft). A rate with a `customerId` overrides the general one.
- **Drivers** are paid a fixed salary (`Employee.baseSalary`) plus a per-trip amount (`perTripPay`, snapshotted into `Job.driverTripPay`).
- **Fuel** is bought at stations, so it is an `Expense` with `category = FUEL`, `litres` and `station`. There is no fuel stock.
- **Revenue** on the dashboard counts a job when it is `DELIVERED`. Cash flow is derived from payments in and expenses/payroll out.

## Live tracking and maps

`/tracking` shows trucks on a map and refreshes positions every 15 seconds. Add the GPS provider's device ID to a truck under **Edit truck details**; when it is blank, the app matches positions by plate number. Locations need latitude and longitude entered as `-6.8327, 39.2925` before trip routes can be drawn.

| Variable | Meaning |
| --- | --- |
| `TRACKING_PROVIDER` | `traccar`, `http`, `demo` or `off`. If empty, development uses clearly labelled invented positions and production has no positions |
| `TRACKING_API_URL`, `TRACKING_API_KEY` | For `traccar`: the Traccar server address (e.g. `https://server.traccar.org`) and an access token made in Traccar under Account > Token. For `http`: GPS provider endpoint and bearer key; the response format and adapter are in `src/lib/tracking/http-provider.ts` |
| `TRACKING_SPEED_LIMIT_KMH` | Over-speed warning threshold; defaults to 80 |
| `TRACKING_TILE_URL` | Optional map tile URL. Defaults to OpenStreetMap's public server; review its [usage policy](https://operations.osmfoundation.org/policies/tiles/) before production use |

### Google Maps

Google Maps is optional. In Google Cloud, enable billing, **Maps JavaScript API**, and **Routes API**; create a JavaScript map ID; then set `GOOGLE_MAPS_API_KEY` and `GOOGLE_MAPS_MAP_ID`. Restrict the key to your site's HTTP referrers and those APIs, and set a budget alert. The browser must receive the key. Without it, the app uses OpenStreetMap and shows a straight line instead of a road route. Routes are for ordinary driving and do not account for truck restrictions.

**Traccar (recommended)** is built in: set `TRACKING_PROVIDER=traccar`. Device **Identifier** (the tracker's IMEI) goes in the truck's GPS tracker ID, or name the device in Traccar with the truck's plate number. Traccar reports speed in knots; the adapter converts to km/h. Traccar 6.1 and newer accept the token directly; older servers are handled by exchanging the token for a session. The generic `http` adapter currently expects a bearer-authenticated HTTP endpoint returning an array (or `{ "data": [...] }`) with `deviceId`, optional `plate`, `lat`, `lng`, `speed`, `heading`, and `timestamp`. Adapt the server-only `src/lib/tracking/http-provider.ts` to the GPS vendor's actual API. Until that is configured, production tracking is off; do not use demo positions as real vehicle locations.

## Deploy on Railway

Same pattern as Brela Desk: the repo carries `railway.json`, and Railway builds it with Nixpacks.

1. Keep the GitHub repo **private**, with everything merged to `main`.
2. Railway → **New Project → Deploy from GitHub repo** → pick `kontena-desk`. The first build will fail until step 4 is done; that is fine.
3. In the same project: **+ New → Database → Add PostgreSQL**.
4. Open the app service → **Variables** and add:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference the Postgres service) |
   | `NODE_ENV` | `production` |
   | `OWNER_NAME`, `OWNER_EMAIL`, `OWNER_PASSWORD` | your first Owner login (see below) |
   | `GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_MAP_ID` | optional, for the Google map (restrict the key to your domain) |
   | `TRACKING_PROVIDER`, `TRACKING_API_URL`, `TRACKING_API_KEY` | optional, once you have a GPS provider |

5. **Settings → Networking → Generate Domain** (or add your own domain), then redeploy and open it.
6. Sign in with the owner you set, then **delete `OWNER_PASSWORD`** from the Variables. Add the rest of the team under **Settings > Users**.

What happens on every deploy (see `railway.json`):

- **Build:** `npm run build` (generates the Prisma client, builds Next.js).
- **Before the new version starts:** `npm run db:deploy` applies any new migrations, then `npm run db:bootstrap` creates the first owner **only if the database has no users yet**. If either fails, the deploy stops and the old version keeps running.
- **Start:** `npm start`, with Railway's health check on `/api/health` (it answers `{"ok":true}` only when the database is reachable).

Notes:

- New database changes: run `npm run db:migrate` locally, commit the new folder in `prisma/migrations/`, merge. The next deploy applies it.
- Never run `npm run db:seed` against production: it refuses to run there, because it contains sample data. Enter your real customers, locations and route rates through the app.
- Turn on **backups** for the Postgres service (Railway → Postgres → Backups). Everything lives in that database.
- The login throttle is kept in the app's memory, so run **one** instance (the default). Behind Railway's proxy the visitor's address is read from the last `X-Forwarded-For` entry.
- Google Fonts and (without a Google key) OpenStreetMap tiles are loaded by the browser from the internet.
- Prices are whole Tanzanian shillings; dates and "today" use Dar es Salaam time.

## Before you go live

Open **Settings > System Status** (owner only) after every deploy. It checks the things below and says what to fix. The app cannot check backups, so do that one yourself.

1. **Backups on, and a restore tested.** Railway > Postgres > Backups. Restore one into a throw-away database and open the app against it.
2. **HTTPS only.** Use the `https://` Railway or custom-domain address. The app already sends HSTS and secure cookies in production.
3. **First owner.** Sign in, then delete `OWNER_PASSWORD` from the Variables. Add a **second owner** so one lost password does not lock you out.
4. **No sample data.** `db:seed` refuses to run in production. Anything called "Sample ..." was added by hand: remove it.
5. **One instance.** The login throttle is in memory. Keep one Railway replica.
6. **AI Advisor** (optional): set `AI_KEY_SECRET` before saving a key. Keep a copy of it somewhere safe; if it is lost, keys must be pasted again.
7. **GPS** (optional): `TRACKING_PROVIDER=traccar` with the Traccar address and token. Never leave demo positions on in production.
8. **Real data in:** locations, customers, route rates, trucks, staff, then users and roles. The Getting started checklist on the Dashboard walks through it.

Security notes:

- Sessions are random tokens stored hashed; cookies are `HttpOnly`, `SameSite=Lax` and `Secure` in production. Server actions check the role on the server, not only in the menu. Passwords use scrypt. Failed sign-ins are throttled; the screen locks when idle.
- `npm audit` currently lists 4 high findings, all under the Prisma command-line tool (`prisma` > `@prisma/config` > `effect`, and the unused MySQL driver `mysql2`). They are build and deploy tools, not code that handles web requests, and the only fix offered is a major Prisma upgrade (8.x). Revisit when upgrading Prisma.

## Mirror main to dnative-hash

The `Mirror main to dnative-hash` GitHub Actions workflow pushes each update to `Swai-D/kontena-desk`'s `main` branch to `dnative-hash/kontena-desk`'s `main` branch. It uses a normal fast-forward push and will fail rather than overwrite unrelated commits on the destination.

The mirror authenticates with a write-enabled SSH deploy key attached only to `dnative-hash/kontena-desk`. Its private key is stored as the `DNATIVE_HASH_DEPLOY_KEY` Actions secret in `Swai-D/kontena-desk`; never commit it or put it in `.env`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Generate the Prisma client and build for production |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run db:migrate` | Create/apply migrations in development |
| `npm run db:deploy` | Apply migrations in production |
| `npm run db:bootstrap` | Create the first owner from `OWNER_*` variables (production deploys run it for you) |
| `npm run db:seed` | Load demo data (refuses to run in production) |
| `npm run db:studio` | Browse the database |

## Template note

The template's stylesheet loads the Geist font from Google Fonts, so the first load needs internet access.
