# PAHUNA — Database Design

PostgreSQL + Prisma. Single shared-schema multi-tenant database; every tenant table carries `businessId`.

## 1. Conventions

- Primary keys: `cuid()`/UUID strings (`@id @default(cuid())`).
- Every tenant-scoped table: `businessId` (required) + `@relation` to `Business`.
- Timestamps: `createdAt`, `updatedAt` on all models; soft-delete via `deletedAt` where history matters (customers, bookings, resources).
- Money: integer minor units (`Int`, e.g., paise/cents) — never floats. Display currency from `Business.currency`.
- Enums for all constrained statuses; no magic strings.
- Indexes on every `businessId`, every FK, and all fields used in filters/conflict queries.
- DB constraints enforce referential integrity and required fields; the API layer never relies on app-only validation.

## 2. ERD Summary

```
Business 1─* Branch
Business 1─* Staff
User 1─* Staff  (membership: user→business+branch+role)
Business 1─* Role 1─* Permission (via RolePermission)
User 1─* Session / PasswordResetToken

Business 1─* Customer 1─* CustomerNote
Business 1─* Resource (table/hall/room/space)  (Resource 1─0..1 Resource parent)
Business 1─* Service / ServiceCategory
Business 1─* Package 1─* PackageItem (→ Service)
Business 1─* MenuCategory 1─* MenuItem

Business 1─* Booking 1─* BookingResource (→ Resource)
                       1─* BookingPackage (→ Package)
                       1─* BookingService (→ Service)
Booking 1─* Payment
Booking 1─* Invoice
Business 1─* Order 1─* OrderItem (→ MenuItem)
Business 1─* HousekeepingTask (→ Resource room)
Business 1─* BlockedPeriod (→ Resource?)
Business 1─* Notification 1─* NotificationRecipient (→ User)
Business 1─* AuditLog
Business 1─* Setting
```

## 3. Models

### 3.1 Tenancy & Identity

**Business**
- `id`, `name`, `slug` (unique), `businessType` (enum), `status` (enum: ACTIVE, SUSPENDED, TRIAL)
- `address`, `phone`, `email`, `website?`, `currency` (default `INR`), `timezone`
- `settings` (Json — configurable per business type)
- `createdAt`, `updatedAt`

**Branch**
- `id`, `businessId`, `name`, `address`, `phone`, `email?`, `active`
- `createdAt`, `updatedAt`

**User** (global identity)
- `id`, `name`, `email` (unique, normalized lowercase), `phone?`
- `passwordHash`, `emailVerifiedAt?`, `active`
- `createdAt`, `updatedAt`

**Staff** (membership: user ↔ business)
- `id`, `businessId`, `userId`, `branchId?`, `roleId`
- `status` (enum: ACTIVE, INACTIVE, INVITED)
- `pin?` (optional local PIN for quick POS login — hashed)
- `createdAt`, `updatedAt`
- Unique `(businessId, userId)`

**Role**
- `id`, `businessId`, `name`, `description?`, `isSystem` (protects Owner/Admin from deletion)
- `createdAt`, `updatedAt`

**Permission**
- `id`, `key` (unique, e.g., `bookings:create`), `name`, `module`, `description?`

**RolePermission**
- `id`, `roleId`, `permissionId` — unique `(roleId, permissionId)`

**Session**
- `id`, `userId`, `refreshTokenHash`, `userAgent?`, `ip?`, `expiresAt`, `revokedAt?`, `createdAt`

**PasswordResetToken**
- `id`, `userId`, `tokenHash`, `expiresAt`, `usedAt?`, `createdAt`

### 3.2 Customers

**Customer**
- `id`, `businessId`, `name`, `phone?`, `email?`, `address?`, `notes?`
- `tags` (String[]), `isGuest` (hotel walk-in), `active`
- `createdAt`, `updatedAt`

**CustomerNote**
- `id`, `customerId`, `userId` (author), `note`, `createdAt`

### 3.3 Resources (Venue / Hall / Table / Room / Space)

Unified `Resource` model powers every reservable physical asset. Type-specific behavior is configuration + UI, not separate tables.

**Resource**
- `id`, `businessId`, `branchId`
- `type` (enum: TABLE, HALL, ROOM, SPACE, OTHER)
- `name` (e.g., "Table 12", "Grand Ballroom", "Deluxe Room 301")
- `description?`, `capacity` (Int), `floor?`, `section?`
- `status` (enum: AVAILABLE, RESERVED, OCCUPIED, CLEANING, MAINTENANCE, OUT_OF_SERVICE)
- `amenities` (String[]), `baseRate?` (Int, minor units)
- `parentId?` (self-relation — e.g., a table inside a hall)
- `sortOrder` (Int), `active` (Boolean)
- `createdAt`, `updatedAt`

**RoomType** (hotel grouping; also usable as table section/venue tier)
- `id`, `businessId`, `name`, `description?`, `capacityAdults?`, `capacityChildren?`, `baseRate?`, `amenities` (String[]), `active`

**ResourceRoomDetail / type-specific extras** — defer to Phase 7 if needed; `Resource` covers rooms today.

### 3.4 Catalog

**ServiceCategory**
- `id`, `businessId`, `name`, `description?`, `sortOrder`

**Service**
- `id`, `businessId`, `categoryId?`, `name`, `description?`, `price` (Int), `durationMinutes?`, `active`
- `createdAt`, `updatedAt`

**Package**
- `id`, `businessId`, `name`, `description?`, `basePrice?` (Int), `terms?`, `capacity?`, `active`
- `createdAt`, `updatedAt`

**PackageItem**
- `id`, `packageId`, `serviceId`, `included` (Boolean), `quantity?`, `price?` (override)
- Unique `(packageId, serviceId)`

**MenuCategory**
- `id`, `businessId`, `name`, `description?`, `sortOrder`, `active`

**MenuItem**
- `id`, `businessId`, `branchId?`, `categoryId`, `name`, `description?`, `price` (Int), `available` (Boolean), `preparationMinutes?`, `sortOrder`
- `createdAt`, `updatedAt`

### 3.5 Booking Engine

**Booking**
- `id`, `businessId`, `branchId`
- `bookingNumber` (unique per business, human-readable, e.g., `BK-000123`)
- `type` (enum: EVENT, RESERVATION, STAY, DINING)
- `status` (enum: PENDING, CONFIRMED, CHECKED_IN, COMPLETED, CANCELLED, NO_SHOW, REJECTED)
- `customerId?`, `createdBy` (userId), `assignedTo?` (userId)
- `startAt`, `endAt`, `guests?`
- `note?`, `internalNote?`
- `totalAmount` (Int), `depositAmount` (Int), `remainingAmount` (Int)
- `paymentStatus` (enum: UNPAID, PARTIAL, PAID, REFUNDED)
- `source` (enum: STAFF, PHONE, WALK_IN, ONLINE_LATER), `channel?`
- `cancellationReason?`, `cancelledAt?`
- `createdAt`, `updatedAt`
- Index: `(businessId, startAt)`, `(businessId, status)`, `(businessId, customerId)`

**BookingResource** (a booking occupies one or more resources over a time range)
- `id`, `bookingId`, `resourceId`
- `startAt`, `endAt`, `price?`, `status` (enum: CONFIRMED, CANCELLED)
- Unique resource conflicts are prevented by the overlap query (see ARCHITECTURE.md §8).

**BookingService**
- `id`, `bookingId`, `serviceId`, `quantity`, `unitPrice`, `status`
- Unique `(bookingId, serviceId)` for a given item

**BookingPackage**
- `id`, `bookingId`, `packageId`, `quantity`, `price`, `status`

### 3.6 Payments & Invoices

**Payment**
- `id`, `businessId`, `bookingId?`, `orderId?`, `customerId?`
- `amount` (Int), `method` (enum: CASH, CARD, UPI, BANK_TRANSFER, CHEQUE, OTHER)
- `status` (enum: PENDING, SUCCESS, FAILED, REFUNDED)
- `reference?` (provider reference; free-form until providers integrate)
- `receivedBy` (userId), `receivedAt`, `note?`
- `createdAt`
- Index: `(businessId, bookingId)`, `(businessId, orderId)`

**Invoice**
- `id`, `businessId`, `bookingId`, `invoiceNumber` (unique per business)
- `amount` (Int), `paidAmount` (Int), `status` (enum: DRAFT, ISSUED, PARTIALLY_PAID, PAID, OVERDUE, CANCELLED)
- `issuedAt`, `dueAt`, `cancelledAt?`
- `createdAt`, `updatedAt`

### 3.7 Restaurant / Cafe

**Order**
- `id`, `businessId`, `branchId`, `orderNumber`
- `type` (enum: DINE_IN, TAKEAWAY, DELIVERY)
- `status` (enum: OPEN, PREPARING, READY, SERVED, COMPLETED, CANCELLED)
- `resourceId?` (table), `customerId?`, `serverId` (userId)
- `subtotal` (Int), `tax` (Int), `discount` (Int), `total` (Int)
- `paymentStatus` (enum: UNPAID, PARTIAL, PAID, REFUNDED)
- `note?`, `createdAt`, `updatedAt`

**OrderItem**
- `id`, `orderId`, `menuItemId`, `name` (snapshot), `quantity`, `unitPrice`, `notes?`
- `status` (enum: PENDING, PREPARING, READY, SERVED, CANCELLED)
- `createdAt`, `updatedAt`

### 3.8 Hotel

**HousekeepingTask**
- `id`, `businessId`, `branchId`, `resourceId` (room)
- `type` (enum: CLEANING, DEEP_CLEAN, TURNOVER, MAINTENANCE)
- `status` (enum: PENDING, IN_PROGRESS, COMPLETED, CANCELLED)
- `assignedTo?` (userId), `priority` (LOW, MEDIUM, HIGH), `scheduledAt?`, `completedAt?`, `note?`
- `createdAt`, `updatedAt`

(Check-in/check-out is modeled as `Booking.status` transitions on a `STAY` booking; room status updates via `Resource.status`.)

### 3.9 Operations & System

**BlockedPeriod** (holidays, maintenance, manual blocks)
- `id`, `businessId`, `resourceId?`, `startAt`, `endAt`, `reason`, `kind` (enum: BLOCKED, MAINTENANCE, HOLIDAY)
- Included in availability/conflict computation.

**Notification**
- `id`, `businessId`, `type` (enum), `title`, `body`, `data` (Json), `createdAt`

**NotificationRecipient**
- `id`, `notificationId`, `userId`, `readAt?`

**AuditLog**
- `id`, `businessId`, `userId`, `action` (e.g., `booking.created`), `entityType`, `entityId`, `metadata` (Json), `ip?`, `createdAt`
- Index: `(businessId, entityType, entityId)`, `(businessId, createdAt)`

**Setting** (key/value per business; also system-level with `businessId = null`)
- `id`, `businessId?`, `key`, `value` (Json), `scope` (BUSINESS | SYSTEM)
- Unique `(businessId, key)` where businessId set

## 4. Enums

```
BusinessType:  RESTAURANT, CAFE, PARTY_PALACE, BANQUET, EVENT_VENUE, HOTEL
ResourceType:  TABLE, HALL, ROOM, SPACE, OTHER
ResourceStatus: AVAILABLE, RESERVED, OCCUPIED, CLEANING, MAINTENANCE, OUT_OF_SERVICE
BookingType:   EVENT, RESERVATION, STAY, DINING
BookingStatus: PENDING, CONFIRMED, CHECKED_IN, COMPLETED, CANCELLED, NO_SHOW, REJECTED
PaymentStatus: UNPAID, PARTIAL, PAID, REFUNDED
PaymentMethod: CASH, CARD, UPI, BANK_TRANSFER, CHEQUE, OTHER
OrderType:     DINE_IN, TAKEAWAY, DELIVERY
OrderStatus:   OPEN, PREPARING, READY, SERVED, COMPLETED, CANCELLED
```

## 5. Multi-Tenancy Enforcement

- All tenant tables have `businessId` and an index on `(businessId, ...)`.
- Repositories always take the scoped `businessId` from the authenticated context; `where: { businessId }` is non-negotiable in every query.
- Unique constraints that must be per-business (e.g., `bookingNumber`) use `@@unique([businessId, bookingNumber])`.
- Cross-tenant reads/writes are treated as critical bugs and covered by integration tests.

## 6. Conflict Prevention (DB-level behavior)

- Overlap query (ARCHITECTURE.md §8) runs inside a transaction before insert/update.
- Row-level locking (`SELECT ... FOR UPDATE` on the resource) prevents concurrent double-booking.
- `BlockedPeriod` rows participate in the same overlap check.

## 7. Migrations & Seed

- Prisma migrations are the single source of schema truth; one migration file per change.
- Seed script creates only **demo data explicitly marked as such** (e.g., a `DEMO` business, sample hall, sample menu) and a bootstrap system `Owner` user. Never fabricate production business data.
- Migration workflow: `npx prisma migrate dev` (dev) / `npx prisma migrate deploy` (prod).

## 8. Money & Time

- All money in minor units (Int). Never float.
- All timestamps UTC in the DB; display converts to the business timezone.
- Time-range arithmetic validated server-side (`startAt < endAt`).
