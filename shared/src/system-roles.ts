import { PERMISSION_CATALOG, type PermissionKey } from "./permissions.js";

export const SYSTEM_ROLES: Record<
  string,
  { description: string; permissions: PermissionKey[] }
> = {
  Owner: {
    description: "Full control over the business",
    permissions: PERMISSION_CATALOG.map((p) => p.key as PermissionKey),
  },
  Admin: {
    description: "Day-to-day administration without role/settings management",
    permissions: PERMISSION_CATALOG.filter(
      (p) => !["roles:manage", "settings:manage"].includes(p.key),
    ).map((p) => p.key as PermissionKey),
  },
  Manager: {
    description: "Operational management of bookings, customers, catalog and payments",
    permissions: [
      "bookings:view", "bookings:create", "bookings:update", "bookings:cancel", "bookings:confirm", "bookings:complete",
      "calendar:view",
      "customers:view", "customers:create", "customers:update",
      "resources:view", "resources:create", "resources:update",
      "catalog:view", "catalog:manage",
      "menu:view", "menu:manage",
      "orders:view", "orders:create", "orders:update", "orders:complete", "orders:cancel",
      "hotel:view", "hotel:checkin", "hotel:housekeeping", "hotel:manage",
      "venue:view", "venue:manage",
      "payments:view", "payments:record", "payments:refund", "invoices:manage",
      "reports:view", "reports:export",
      "portal:manage",
      "staff:view",
      "settings:view",
      "notifications:view",
    ],
  },
  Receptionist: {
    description: "Front-desk: bookings, customers and payments",
    permissions: [
      "bookings:view", "bookings:create", "bookings:update", "bookings:cancel",
      "calendar:view",
      "customers:view", "customers:create", "customers:update",
      "resources:view",
      "venue:view",
      "payments:view", "payments:record",
      "notifications:view",
    ],
  },
  Staff: {
    description: "General staff access",
    permissions: [
      "bookings:view",
      "calendar:view",
      "customers:view",
      "resources:view",
      "menu:view",
      "orders:view", "orders:create", "orders:update",
      "hotel:view", "hotel:housekeeping",
      "venue:view",
      "payments:view",
      "notifications:view",
    ],
  },
};
