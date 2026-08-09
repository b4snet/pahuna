# PAHUNA — Architecture

## 1. High-Level Overview

```
                  ┌──────────────────────────────┐
                  │           PAHUNA              │
                  │                              │
   ┌──────────────┴─────────────────────────────┐ │
   │                FRONTEND                    │ │
   │   React · TypeScript · Vite · Tailwind     │ │
   │   GSAP · Lucide · TanStack Query · RHF    │ │
   └──────────────┬─────────────────────────────┘ │
                  │ REST / JSON (Authorization)   │
                  ▼                              │
   ┌───────────────────────────────────────────┐ │
   │                BACKEND                    │ │
   │   Node.js · Express · TypeScript          │ │
   │   Auth · RBAC · Business Logic · Zod      │ │
   │   Rate limiting · Audit · Conflict checks │ │
   └──────────────┬─────────────────────────────┘ │
                  │ Prisma                         │
                  ▼                              │
   ┌───────────────────────────────────────────┐ │
   │            PostgreSQL (single DB)          │ │
   │        Multi-tenant via businessId         │ │
   └───────────────────────────────────────────┘ ┘
```

Single-deployment multi-tenancy: one database, one backend, one frontend. Tenants (businesses) are isolated by a `businessId` scope enforced on every query.

## 2. Monorepo Layout

```
pahuna/
├── package.json              # npm workspaces: client, server, shared
├── .env.example              # environment template (never commit .env)
├── client/                   # React SPA
│   └── src/
│       ├── app/              # router, providers, guards, query client
│       ├── components/       # ui/ (design system primitives) + common
│       ├── features/         # one folder per feature module
│       │   ├── auth/
│       │   ├── onboarding/
│       │   ├── dashboard/
│       │   ├── customers/
│       │   ├── bookings/
│       │   ├── calendar/
│       │   ├── resources/
│       │   ├── menu/
│       │   ├── orders/
│       │   ├── hotel/
│       │   ├── events/
│       │   ├── payments/
│       │   ├── reports/
│       │   ├── settings/
│       │   └── admin/
│       ├── hooks/
│       ├── lib/              # API client, auth storage, utils
│       ├── styles/
│       └── types/            # re-exports from shared
├── server/                   # Express API
│   └── src/
│       ├── config/           # env parsing (zod), constants
│       ├── middleware/       # auth, require-permission, validate, errors, rate-limit, tenant-scope
│       ├── modules/          # one folder per feature module
│       │   └── <module>/
│       │       ├── routes.ts
│       │       ├── controller.ts
│       │       ├── service.ts     # business logic
│       │       ├── repository.ts  # Prisma data access
│       │       └── schema.ts      # zod input schemas
│       ├── utils/
│       ├── seed/
│       └── index.ts
├── prisma/                   # schema.prisma, migrations/, seeds
└── shared/                   # shared TS types, zod schemas, permission keys
```

## 3. Frontend Architecture

- **React + TypeScript + Vite**, feature-folder structure.
- **React Router** with route guards (auth + permission). Guards gate navigation only; real security is server-side.
- **TanStack Query** for all server state (caching, invalidation, optimistic updates).
- **React Hook Form + Zod** for forms (shared schemas validate client and server identically).
- **Zustand** for small amounts of local/UI state (theme, layout, current branch).
- **Design system** primitives in `components/ui/` (Button, Input, Badge, Table, Modal, Drawer, BottomSheet, etc.) — see DESIGN_SYSTEM.md.
- **API client** in `lib/api.ts`: attaches access token, handles 401 refresh flow, normalizes errors.

Mobile strategy: layouts are designed mobile-first (bottom nav, bottom sheets, sticky action bars). Desktop adds a sidebar and wide tables, but the DOM/UX is driven by the same responsive design system.

## 4. Backend Architecture

Strict layering — routes → controller → service → repository → Prisma.

```
HTTP Request
   → express routes        (method, path, permission requirement)
   → middleware            (auth → tenant scope → rbac → validation → rate limit)
   → controller            (shapes request/response, no business logic)
   → service               (business rules: conflict detection, state machines, totals)
   → repository            (Prisma queries, always scoped by businessId)
   → PostgreSQL
```

- **Validation:** every input validated with Zod at the route layer (`validate` middleware). Shared schemas live in `shared/`.
- **Errors:** centralized error handler maps typed errors (validation, not-found, conflict, forbidden, unauthorized, rate-limited) to consistent JSON `{ error: { code, message, details? } }`.
- **Business logic isolation:** services never depend on HTTP concerns; repositories never contain business rules.

## 5. Multi-Tenancy

- **Model:** single shared-schema database. Every tenant-scoped table has `businessId`.
- **Enforcement:** the tenant scope is derived from the authenticated session (the JWT carries `businessId`), not from user input. A middleware injects the scoped `businessId` into the request context; repositories always filter by it.
- **Users → businesses:** users sign in globally; a membership (`Staff`) links a user to a business and branch with a role. Sessions are per user; the active business is resolved from the session.
- **Isolation rules:** tenants never see or receive another tenant's rows. Cross-tenant data leakage is a critical bug.

## 6. Authentication & Sessions

- **Password:** hashed with argon2/bcrypt (cost tuned), never stored in plaintext.
- **Tokens:** short-lived access token (JWT, ~15 min) + long-lived refresh token stored as a hash in a `Session` table (revocable, rotated on use).
- **Flow:** login → tokens issued → client stores access token in memory + refresh token in a secure httpOnly cookie. Access-token refresh transparently handled by the API client on 401.
- **Password reset:** `PasswordResetToken` (hashed, expiring, single-use); provider delivery later.
- **Rate limiting:** auth endpoints (login, reset) and general API guarded.

## 7. Authorization (RBAC)

- Permission catalog uses `module:action` keys (e.g., `bookings:create`, `payments:record`, `staff:manage`).
- Roles map to many permissions; custom roles allowed. System roles seeded per business: Owner, Admin, Manager, Receptionist, Staff.
- **Enforcement:** route-level `requirePermission('bookings:create')` middleware runs on every sensitive endpoint. The client hides/disabled UI by permission but never trusts it.
- Owner bypasses checks (implicit super-admin).
- Permission lookups are cached/denormalized per session and refreshed on change.

## 8. Conflict Detection (Booking Engine)

Availability is verified server-side on create/edit of any booking:

```sql
SELECT COUNT(*)
FROM booking_resource br
JOIN booking b ON b.id = br.booking_id
WHERE br.resource_id = :resourceId
  AND b.status NOT IN ('CANCELLED', 'REJECTED', 'NO_SHOW')
  AND br.start_at < :endAt
  AND br.end_at   > :startAt;
```

Any count > 0 → 409 Conflict with human-readable detail (which resource, which dates). The check runs inside a transaction with the row lock to prevent race conditions (double-click, concurrent requests).

## 9. API Conventions

- REST under `/api/v1`.
- Resources: `GET /:resource`, `GET /:resource/:id`, `POST /:resource`, `PATCH /:resource/:id`, `DELETE /:resource/:id` (soft delete where business rules require history).
- Consistent response envelopes: `{ data }` for success, `{ error: { code, message, details? } }` for errors.
- Pagination: `?page=&pageSize=` on list endpoints; stable ordering.
- List endpoints support search, filter, and sort via query params.

## 10. Configuration

- All secrets/connection strings via environment variables (`.env`, `.env.example` committed; `.env` never committed).
- Server config parsed and validated with Zod at boot (fail fast).
- Business-level configuration stored in the database (tenant settings), never in code.

## 11. Security Baseline

- Auth + RBAC + server-side validation on all writes.
- Rate limiting on auth and public-ish endpoints.
- Helmet-style headers, CORS locked to client origin, no secrets in frontend code.
- Duplicate-submission protection (idempotency keys on payment-like endpoints).
- Audit logging for sensitive actions (create/update/cancel/delete/payment/permission changes).
- Input length/type limits; JSON body size limits.

## 12. Testing Strategy

- **Unit:** services and conflict detection (Vitest/Jest).
- **Integration:** API tests with a test database (supertest).
- **Frontend:** component tests for critical workflows (Vitest + Testing Library).
- **E2E (Phase 11):** Playwright covering the core staff flows on mobile viewports.
- Manual responsive QA per feature before it is marked complete.

## 13. Deployment (later)

- Single Node service + static client build served behind a reverse proxy (or CDN for client + containerized API).
- Managed PostgreSQL (backups, point-in-time recovery).
- CI runs typecheck, lint, tests on every PR.
