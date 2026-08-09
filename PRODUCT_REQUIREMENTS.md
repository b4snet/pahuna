# PAHUNA — Product Requirements

## 1. Vision

PAHUNA is a reusable commercial hospitality management platform. One system serves restaurants, cafes, party palaces, banquet venues, event venues, and hotels. Business-specific modules activate based on the tenant's business type and configuration.

A staff member with only a phone should be able to:

1. Open PAHUNA
2. See today's events
3. Check availability
4. Find a customer
5. Create a booking
6. Confirm payment

## 2. Platform Principles

- **Functionality first.** No button, form, filter, workflow, or API is decorative. Every element that looks functional must work.
- **Configurable, not hard-coded.** Modules enable/disable per business type.
- **Mobile-first.** Phones are first-class citizens. The desktop is a large-screen variant, never the reverse.
- **Multi-tenant.** One deployment, isolated tenants (businesses).
- **Server-side trust.** All authorization and availability checks happen server-side.

## 3. Business Types (configurable)

| Business Type | Enabled modules (typical) |
| ------------- | ------------------------- |
| Restaurant    | Dining tables, orders, menu, kitchen workflow, payments |
| Cafe          | Tables, orders, menu, payments |
| Party Palace  | Halls, events, packages, guest counts, deposits, schedules |
| Banquet       | Halls, events, packages, guest counts, deposits |
| Event Venue   | Spaces, events, packages, services |
| Hotel         | Rooms, room types, housekeeping, check-in/out, reservations |

## 4. Scope Boundaries

**In scope (now):** management software only.

**Out of scope (now):**
- Public marketing website, landing page, public business website
- Payment provider integrations (architecture only, providers later)
- Customer-facing portal / online booking (later stage)
- Fabricated business data (seed data only, always marked)

## 5. Functional Requirements

### 5.1 Authentication (Core)

- Login / logout, secure sessions, protected routes.
- Password reset architecture (request + reset flows).
- Secure password hashing; never store or log plaintext.
- Session revocation and refresh-token rotation.
- Rate limiting on auth endpoints.
- Email verification architecture (provider later).

### 5.2 Onboarding (Core)

- Simple, mobile-friendly guided onboarding collecting: business name, business type, location, contact info, configuration, branches, spaces/resources, staff, basic settings.
- Onboarding may be completed in steps and resumed.

### 5.3 RBAC (Core)

- Roles: Owner, Admin, Manager, Receptionist, Staff, plus custom roles.
- Granular permissions (`module:action`), enforced server-side on every sensitive operation.
- Owner is tenant super-admin.
- Permission changes take effect immediately (no stale frontend trust).

### 5.4 Customers (Core)

- Profile: name, phone, email, address, notes, tags.
- History: bookings, reservations, payments, activity.
- Search by name/phone/email.
- Customer notes with author + timestamp.

### 5.5 Booking / Reservation Engine

- Lifecycle: created → pending → confirmed → (checked-in) → completed; plus cancelled, rejected, no-show.
- Operations: create, view, edit, cancel, confirm, reject, complete; search, filter, sort; full history.
- Double-booking prevention is mandatory and verified server-side (overlapping time ranges on the same resource are rejected, excluding cancelled/rejected bookings).

### 5.6 Calendar

- Day, week, and month views.
- Shows reservations, bookings, events, resource availability, blocked periods, conflicts.
- Fully usable on mobile (touch-friendly).

### 5.7 Venue / Space / Resource Management

- Configurable resources: halls, event spaces, rooms, tables, and other reservable resources.
- Each resource: name, description, capacity, facilities/amenities, pricing, availability, status, sort order.
- Status workflow per type (e.g., table: available/occupied/reserved/cleaning; room: available/occupied/reserved/cleaning/maintenance).

### 5.8 Packages & Services

- CRUD + activate/deactivate for packages and services.
- Fields: name, description, pricing, included items, availability, terms, capacity.
- Packages can bundle services.

### 5.9 Restaurant / Cafe Module (opt-in)

- Tables, table status, table reservations.
- Menu items, categories, availability, pricing.
- Orders, order items, order status, payment.
- Basic kitchen workflow (order → preparing → ready → served).
- Never forced onto non-restaurant businesses.

### 5.10 Hotel Module (opt-in)

- Rooms, room types, room availability.
- Guest records, reservations, check-in, check-out.
- Room status, housekeeping tasks, payments.

### 5.11 Event Venue Module (opt-in)

- Event types, halls/spaces, packages, guest count, event schedules.
- Availability, deposits, remaining balance, event status.

### 5.12 Payments & Finance

- Total, deposit, remaining amount, payment status, method, transaction reference, history.
- Record payments without a provider; provider integration architected for later.
- Invoices, outstanding balances, deposit tracking.

### 5.13 Business Intelligence

- Revenue, bookings, reservations, occupancy, resource utilization, customer statistics, popular services, event statistics, payment statistics.
- Reports and charts must use real database data. No decorative fake charts.

### 5.14 Notifications (Core)

- Architecture for booking, payment, reservation-reminder, staff, admin, and customer notifications.
- In-app notifications first; external providers (email/SMS) integrated later, never fabricated.

### 5.15 Audit Logs (Core)

- Record user, action, entity, entity ID, timestamp, metadata for important actions (booking created/updated/cancelled, payment recorded, staff created, permission/settings changed).

### 5.16 Settings & Administration

- Business settings, branches, roles/permissions, staff, system configuration, content/configuration.
- System-level settings separated from tenant settings.

## 6. Non-Functional Requirements

| Area | Requirement |
| ---- | ----------- |
| Mobile UX | All key workflows must be completed on a phone. Touch targets ≥44px. Bottom navigation on mobile. |
| Performance | Fast loads, responsive interactions; no unnecessary animation overhead. |
| Security | Auth, authorization, RBAC, input + server-side validation, secure sessions, env-based secrets, rate limiting, conflict protection, duplicate-submission protection, audit logging. |
| Accessibility | Keyboard operable, semantic HTML, focus states, WCAG-conscious contrast. |
| Data integrity | Database constraints; no orphaned tenant data. |
| Code quality | TypeScript, reusable components/services, small focused functions, separation of concerns. |
| Reliability | Proper error handling, validation, no fake success states. |

## 7. Design Requirements

- One unified design system (see [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)).
- Lucide icons only; GSAP used only where animation improves UX.
- Premium, clean, professional, calm. No generic AI-dashboard look, no excessive gradients/glassmorphism/shadows/random colors.

## 8. Success Criteria

- A restaurant employee can take and serve an order quickly.
- A cafe manager understands the interface immediately.
- A party palace manager can manage bookings, deposits, and schedules.
- A hotel manager can manage rooms, guests, and housekeeping.
- An owner has full operational visibility across branches.
- All modules function with real data end-to-end.
