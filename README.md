# PAHUNA

Production-grade, mobile-first hospitality management platform.

PAHUNA is a multi-tenant SaaS for hospitality businesses — restaurants, cafes, party palaces, banquet halls, event venues, and hotels. It is a real, functional operating system, not a demo or template.

**Current scope: management software + a customer-facing portal.** The portal ships public booking pages, payment collection links and QR table ordering; the full marketing website is intentionally out of scope for this stage.

---

## Status

- **Stage:** Phase 11 — Customer-facing portal & digital channels (complete)
- **Progress:** `npm run typecheck` and `npm run build` pass for all workspaces. PostgreSQL running (portable instance, port 5433); migrations + seed applied. Server API (auth, onboarding, business, staff, roles, permissions, RBAC, customers, resources, catalog, bookings, calendar, menu, orders, hotel, venue, finance, reports) verified end-to-end. Client: login/register/reset UI, onboarding wizard, responsive app shell (desktop sidebar + mobile bottom nav), dashboard with real stat widgets, staff management, roles & permissions editor, settings (business profile + branches + account), in-app notifications with live triggers, customers management (search, tags, notes, guest tracking), resources management (types, statuses, filters), catalog management (service categories, services, packages with bundled items), bookings + calendar (availability, conflict prevention, deep-links), menu management (categories, items, availability), orders (dine-in/takeaway/delivery, table occupancy, kitchen item flow, inline payments), hotel (stays on the booking engine, room types, room status, check-in/out, auto turnover + housekeeping task flow), event venue (event types, hall/space booking on the booking engine, guest counts, deposits, status flow confirm/check-in/complete/no-show/cancel, hall status reconciliation), finance (payment records for bookings & orders, booking payment status sync, refunds, invoice lifecycle from bookings with auto paid-status sync, finance summary with collected/today/refunded/outstanding/deposits), business intelligence reports (overview trends, revenue by method/source, bookings by type/status, top customers, resource utilization, top menu items/services/packages, CSV export, day/week/month grouping, branch filtering — all from live database data with dependency-free charts), session store with refresh-on-401, auth + permission guards, customer portal (`/b/:slug` public booking, `/pay/:token` payment links, `/table/:token` QR ordering — all gated by per-business `publicEnabled` and `portal:manage` for staff management).
- **Next:** Phase 12 — Hardening (security review, audit logs, testing, performance, accessibility, mobile QA).
- See [DEVELOPMENT_LOG.md](./DEVELOPMENT_LOG.md) for the full history.

---

## Tech Stack

| Layer        | Technology                          |
| ------------ | ----------------------------------- |
| Frontend     | React, TypeScript, Vite, Tailwind CSS, GSAP, Lucide |
| Backend      | Node.js, Express, TypeScript        |
| Database     | PostgreSQL                          |
| ORM          | Prisma                              |
| Validation   | Zod                                 |
| Client state | TanStack Query, Zustand             |
| Forms        | React Hook Form + Zod               |

---

## Repository Structure

```
pahuna/
├── client/               # React + Vite + TS + Tailwind (mobile-first)
├── server/               # Express + TS API
├── prisma/               # Prisma schema, migrations, seed
├── shared/               # Shared TS types, Zod schemas, permission catalog
├── *.md                  # Documentation set (root)
├── package.json          # npm workspaces root
└── .env.example          # Environment variable template
```

---

## Modules

| Module                  | Description                                                         |
| ----------------------- | ------------------------------------------------------------------- |
| Core                    | Auth, users, roles, permissions, onboarding, branches, staff, audit |
| Customers               | Profiles, contact info, history, notes, activity                    |
| Booking Engine          | Reservations/bookings, availability, calendar, conflict prevention  |
| Venue & Resources       | Halls, spaces, rooms, tables, facilities, status                    |
| Packages & Services     | Pricing, included items, availability, terms                        |
| Restaurant / Cafe       | Tables, orders, menu, kitchen workflow, payments                    |
| Hotel                   | Rooms, room types, reservations, check-in/out, housekeeping         |
| Event Venue             | Events, halls, packages, guest counts, deposits, schedules          |
| Finance                 | Payments, deposits, outstanding balances, invoices                  |
| Business Intelligence   | Revenue, occupancy, utilization, reports, analytics                 |
| Customer Portal         | Public booking pages, payment collection links, QR table ordering   |
| Administration          | Staff, roles, permissions, settings, branches, config, audit        |

---

## Roadmap (Phases)

1. **Foundation** — documentation, architecture, design system, database
2. **Authentication** — onboarding, business setup, users, roles, permissions
3. **Shell** — dashboard, navigation, mobile nav, notifications, settings
4. **Catalog** — customers, resources (venues, halls, tables, rooms), packages, services
5. **Booking Engine** — reservations, availability, calendar, conflict prevention
6. **Restaurant / Cafe** — tables, orders, menu, payments
7. **Hotel** — rooms, reservations, guests, check-in/out, housekeeping
8. **Event Venue** — events, halls, packages, guest counts, deposits, schedules
9. **Finance** — payments, invoices, transactions, outstanding balances
10. **Business Intelligence** — reports, analytics, revenue, occupancy, utilization
11. **Customer Portal** — public booking, payment links, QR ordering
12. **Hardening** — security, audit logs, testing, performance, accessibility, mobile QA

See [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md) and [MASTER_RULES.md](./MASTER_RULES.md) for full requirements.

---

## Getting Started

**Prerequisites:** Node.js 20.19+ (tested on v26), PostgreSQL (any instance).

**Portable PostgreSQL (recommended, no install):**
1. `npm install`
2. Copy `.env.example` to `.env` (defaults point at the portable instance).
3. One-time database setup: `.\scripts\setup-db.ps1` (downloads isolated PostgreSQL 16 to `%LOCALAPPDATA%\pahuna-pg`, port 5433 — no admin, no service).
4. Apply the schema: `npm run prisma:deploy`
5. Seed demo data: `npm run prisma:seed`
6. Run both apps: `npm run dev` → client at `http://localhost:5173`, API at `http://localhost:4000`

Manage the database anytime with `.\scripts\db.ps1 {status|start|stop}`; reset it with `.\scripts\reset-db.ps1`.

**Demo login:** `owner@demo.getpahuna.test` / `demo-password-change-me` (clearly marked seed data).

Without a database, the API still boots and reports `db: "down"` on `/api/v1/health`.

---

## API (v1) — current surface

| Route | Purpose |
| ----- | ------- |
| `POST /api/v1/auth/register` | Create tenant + owner (bcrypt), system roles, session |
| `POST /api/v1/auth/login` | Email/password → access + refresh tokens |
| `POST /api/v1/auth/refresh` | Rotate refresh token (old token invalidated) |
| `POST /api/v1/auth/logout` | Revoke session immediately |
| `GET /api/v1/auth/me` | Current session user, role, business, permissions |
| `POST /api/v1/auth/request-password-reset` / `reset-password` | Reset flow (dev returns token) |
| `POST /api/v1/onboarding` | Complete guided business setup (business, branch, resources, hours) |
| `GET/PATCH /api/v1/business` | Business details / update |
| `POST/PATCH /api/v1/business/branches` | Branch create/update |
| `GET/POST /api/v1/staff`, `PATCH /api/v1/staff/:id` | Staff management (invite flow with temp password) |
| `GET/POST /api/v1/roles`, `PATCH /api/v1/roles/:id`, `PUT /api/v1/roles/:id/permissions` | Role + permission management |
| `GET /api/v1/permissions` | Permission catalog (48 keys, module-scoped) |
| `GET/POST /api/v1/customers`, `GET/PATCH /api/v1/customers/:id`, `POST /api/v1/customers/:id/notes` | Customers: list/search, create, detail, update, add note |
| `GET/POST /api/v1/resources`, `PATCH/DELETE /api/v1/resources/:id` | Resources: list w/ filters, create, update status, delete (guarded) |
| `GET/POST /api/v1/catalog/categories`, `PATCH/DELETE /api/v1/catalog/categories/:id` | Service categories |
| `GET/POST /api/v1/catalog/services`, `PATCH/DELETE /api/v1/catalog/services/:id` | Services (priced offerings) |
| `GET/POST /api/v1/catalog/packages`, `PATCH/DELETE /api/v1/catalog/packages/:id` | Packages with bundled items (service, quantity, price, included) |
| `GET/POST /api/v1/bookings`, `GET /api/v1/bookings/availability`, `GET/PATCH/DELETE /api/v1/bookings/:id`, `PATCH /api/v1/bookings/:id/status` | Bookings: list, availability, create, update, set-status, delete |
| `GET /api/v1/calendar` | Calendar events for active bookings |
| `GET/POST /api/v1/menu/categories`, `PATCH/DELETE /api/v1/menu/categories/:id` | Menu categories (409 when items attached) |
| `GET/POST /api/v1/menu/items`, `PATCH/DELETE /api/v1/menu/items/:id` | Menu items (search, category/availability/branch filters; 409 when used by orders) |
| `GET/POST /api/v1/orders`, `GET/PATCH/DELETE /api/v1/orders/:id`, `PATCH /api/v1/orders/:id/status`, `PATCH /api/v1/orders/:id/items/:itemId/status`, `POST /api/v1/orders/:id/payments` | Orders: list/create, detail/update/delete, status flow, kitchen item flow, inline payments |
| `GET /api/v1/hotel/rooms` | Rooms list with status, rate, branch |
| `GET/POST /api/v1/hotel/room-types`, `PATCH/DELETE /api/v1/hotel/room-types/:id` | Room types: list/create, update/delete (hotel:manage) |
| `GET/POST /api/v1/hotel/stays`, `GET/DELETE /api/v1/hotel/stays/:id`, `PATCH /api/v1/hotel/stays/:id/status` | Stays on the booking engine: list/create, get/delete, check-in/checkout/cancel status flow |
| `GET/POST /api/v1/hotel/housekeeping`, `PATCH/DELETE /api/v1/hotel/housekeeping/:id`, `PATCH /api/v1/hotel/housekeeping/:id/status` | Housekeeping tasks: list/create, update, status flow (auto room release on complete) |
| `GET/POST /api/v1/venue/event-types`, `PATCH/DELETE /api/v1/venue/event-types/:id` | Event types: list/create, update/delete (venue:manage) |
| `GET /api/v1/venue/halls` | Halls/spaces list (HALL/SPACE resources) with status, capacity, rate, branch |
| `GET/POST /api/v1/venue/events`, `GET/DELETE /api/v1/venue/events/:id`, `PATCH /api/v1/venue/events/:id/status` | Events on the booking engine: list/create (hall conflict prevention), get/delete, confirm/check-in/complete/no-show/cancel status flow |
| `GET /api/v1/finance/summary` | Finance summary: collected, today collected, refunded, outstanding, deposits (payments:view) |
| `GET /api/v1/finance/payments`, `GET /api/v1/finance/payments/:id`, `POST /api/v1/finance/payments` | Payment records for bookings & orders: list/detail (payments:view), record booking payment (payments:record, overpay guard) |
| `POST /api/v1/finance/payments/:id/refund` | Refund a successful payment (payments:refund), syncs booking/order + invoice paid status |
| `GET/POST /api/v1/finance/invoices`, `GET /api/v1/finance/invoices/:id`, `PATCH /api/v1/finance/invoices/:id/status`, `DELETE /api/v1/finance/invoices/:id` | Invoices from bookings (invoices:manage): list/create (INV-YYYY-NNNNNN, duplicate guard), issue/cancel with derived paid status, delete drafts only |
| `GET /api/v1/reports/overview` | Report KPIs + daily/weekly/monthly trends (collected, bookings, orders) for a range (reports:view) |
| `GET /api/v1/reports/revenue` | Revenue summary: collected/refunded/outstanding/deposits, breakdown by payment method and source (BOOKING/ORDER) |
| `GET /api/v1/reports/bookings` | Bookings report: totals, cancelled/completed, cancellation rate, by type and status |
| `GET /api/v1/reports/customers` | Customer report: totals, new-in-range, top customers by spend |
| `GET /api/v1/reports/resources` | Resource utilization: booked/available hours and % per resource, branch-aware |
| `GET /api/v1/reports/menu` | Menu report: top items, top services, top packages by revenue |
| `GET /api/v1/reports/export` | CSV export of any report dataset (reports:export), text/csv + Content-Disposition |
| `GET /api/v1/public/business/:slug` | Public business discovery (404 unless `publicEnabled`) |
| `GET /api/v1/public/business/:slug/availability` | Public availability (resources + busy/blocked slots) for a window |
| `POST /api/v1/public/business/:slug/bookings` | Public booking request (source ONLINE, conflict-checked, returns access token) |
| `GET /api/v1/public/bookings/:token`, `POST /api/v1/public/bookings/:token/cancel` | Customer booking lookup / cancel via access token |
| `GET /api/v1/public/links/:token`, `POST /api/v1/public/links/:token/pay` | Resolve a payment link / record payment (410 for used/cancelled/expired) |
| `GET /api/v1/public/table/:token`, `POST /api/v1/public/table/:token/orders` | QR table menu (server-side prices) / place a DINE_IN order |
| `GET/PATCH /api/v1/portal/settings` | Portal settings toggles (publicEnabled, publicBookingEnabled, qrOrderingEnabled) — `portal:manage` |
| `GET /api/v1/portal/links`, `POST /api/v1/portal/links/payment`, `POST /api/v1/portal/links/table`, `POST /api/v1/portal/links/:id/revoke` | Payment/QR link management — `portal:manage` |

Auth is bearer-token; every request validates the session server-side, and protected routes enforce RBAC in the database (Owner is implicit super-admin).

---

## Documentation

- [MASTER_RULES.md](./MASTER_RULES.md) — governing rules and standards
- [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md) — product requirements
- [ARCHITECTURE.md](./ARCHITECTURE.md) — system architecture
- [DATABASE.md](./DATABASE.md) — database design
- [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) — UI/UX design system
- [DEVELOPMENT_LOG.md](./DEVELOPMENT_LOG.md) — development history

---

## Principles

- Never sacrifice functionality for appearance; no fake functionality.
- Mobile-first: built for phones first, desktop is the "large screen" variant.
- Multi-tenant, configurable per business type — never hard-code one vertical.
- Server-side authorization on every sensitive operation; never trust the frontend.
- Real data only; demo data is always explicitly marked as demo/seed.
- Built methodically, phase by phase, verified as it ships.
