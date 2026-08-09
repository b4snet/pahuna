export interface PermissionDefinition {
  module: string;
  key: string;
  name: string;
  description?: string;
}

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  { module: "auth", key: "auth:login", name: "Sign in", description: "Authenticate to the platform" },
  { module: "auth", key: "auth:impersonate", name: "Impersonate user", description: "Temporarily act as another staff member" },

  { module: "bookings", key: "bookings:view", name: "View bookings" },
  { module: "bookings", key: "bookings:create", name: "Create bookings" },
  { module: "bookings", key: "bookings:update", name: "Update bookings" },
  { module: "bookings", key: "bookings:cancel", name: "Cancel bookings" },
  { module: "bookings", key: "bookings:confirm", name: "Confirm bookings" },
  { module: "bookings", key: "bookings:complete", name: "Complete bookings" },
  { module: "bookings", key: "bookings:delete", name: "Delete bookings" },

  { module: "calendar", key: "calendar:view", name: "View calendar" },

  { module: "customers", key: "customers:view", name: "View customers" },
  { module: "customers", key: "customers:create", name: "Create customers" },
  { module: "customers", key: "customers:update", name: "Update customers" },
  { module: "customers", key: "customers:delete", name: "Delete customers" },

  { module: "resources", key: "resources:view", name: "View resources" },
  { module: "resources", key: "resources:create", name: "Create resources" },
  { module: "resources", key: "resources:update", name: "Update resources" },
  { module: "resources", key: "resources:delete", name: "Delete resources" },

  { module: "catalog", key: "catalog:view", name: "View packages & services" },
  { module: "catalog", key: "catalog:manage", name: "Manage packages & services" },

  { module: "menu", key: "menu:view", name: "View menu" },
  { module: "menu", key: "menu:manage", name: "Manage menu" },

  { module: "orders", key: "orders:view", name: "View orders" },
  { module: "orders", key: "orders:create", name: "Create orders" },
  { module: "orders", key: "orders:update", name: "Update orders" },
  { module: "orders", key: "orders:complete", name: "Complete orders" },
  { module: "orders", key: "orders:cancel", name: "Cancel orders" },

  { module: "hotel", key: "hotel:view", name: "View rooms & stays" },
  { module: "hotel", key: "hotel:checkin", name: "Check in / check out guests" },
  { module: "hotel", key: "hotel:housekeeping", name: "Manage housekeeping" },
  { module: "hotel", key: "hotel:manage", name: "Manage rooms & room types" },

  { module: "venue", key: "venue:view", name: "View events & halls" },
  { module: "venue", key: "venue:manage", name: "Manage events & event types" },

  { module: "payments", key: "payments:view", name: "View payments" },
  { module: "payments", key: "payments:record", name: "Record payments" },
  { module: "payments", key: "payments:refund", name: "Refund payments" },
  { module: "payments", key: "invoices:manage", name: "Manage invoices" },

  { module: "reports", key: "reports:view", name: "View reports" },
  { module: "reports", key: "reports:export", name: "Export reports" },

  { module: "portal", key: "portal:manage", name: "Manage customer portal", description: "Customer portal settings, payment links and QR ordering links" },

  { module: "staff", key: "staff:view", name: "View staff" },
  { module: "staff", key: "staff:manage", name: "Manage staff" },

  { module: "roles", key: "roles:view", name: "View roles" },
  { module: "roles", key: "roles:manage", name: "Manage roles" },

  { module: "branches", key: "branches:manage", name: "Manage branches" },

  { module: "settings", key: "settings:view", name: "View settings" },
  { module: "settings", key: "settings:manage", name: "Manage settings" },

  { module: "audit", key: "audit:view", name: "View audit logs" },
  { module: "notifications", key: "notifications:view", name: "View notifications" },
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOG)[number]["key"];
