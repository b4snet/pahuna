import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { PERMISSION_CATALOG, type PermissionKey } from "@pahuna/shared";

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// SEED — DEMO DATA ONLY.
// Everything created here lives inside a business named "Pahuna Demo Venue"
// and is clearly demo content. It never represents real production business
// data. Run with: npm run prisma:seed
// ---------------------------------------------------------------------------

const DEMO = {
  businessSlug: "pahuna-demo",
  businessName: "Pahuna Demo Venue",
  ownerEmail: "owner@demo.getpahuna.test",
  ownerName: "Demo Owner",
  ownerPassword: "demo-password-change-me",
  branchName: "Main Branch",
};

const ROLE_PERMISSIONS: Record<string, PermissionKey[]> = {
  Owner: PERMISSION_CATALOG.map((p) => p.key as PermissionKey),
  Admin: PERMISSION_CATALOG.filter((p) => !["roles:manage", "settings:manage"].includes(p.key)).map(
    (p) => p.key as PermissionKey,
  ),
  Manager: [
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
  Receptionist: [
    "bookings:view", "bookings:create", "bookings:update", "bookings:cancel",
    "calendar:view",
    "customers:view", "customers:create", "customers:update",
    "resources:view",
    "menu:view",
    "orders:view", "orders:create", "orders:update",
    "venue:view",
    "payments:view", "payments:record",
    "notifications:view",
  ],
  Staff: [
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
};

async function main() {
  // Permissions are global (not tenant-scoped).
  for (const permission of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: { name: permission.name, module: permission.module, description: permission.description },
      create: {
        key: permission.key,
        name: permission.name,
        module: permission.module,
        description: permission.description,
      },
    });
  }
  console.log(`Seeded ${PERMISSION_CATALOG.length} permissions.`);

  const business = await prisma.business.upsert({
    where: { slug: DEMO.businessSlug },
    update: {},
    create: {
      slug: DEMO.businessSlug,
      name: DEMO.businessName,
      businessType: "PARTY_PALACE",
      status: "ACTIVE",
      currency: "INR",
      timezone: "Asia/Kolkata",
      address: "Demo address — replace in onboarding",
      config: {
        onboardingCompleted: false,
        modules: { restaurant: false, hotel: false, venue: true },
      },
    },
  });
  console.log(`Business ready: ${business.name} (${business.id})`);

  const branch = await prisma.branch.upsert({
    where: { id: business.id + "-main" },
    update: {},
    create: {
      id: business.id + "-main",
      businessId: business.id,
      name: DEMO.branchName,
      address: "Demo address — replace in onboarding",
    },
  });
  console.log(`Branch ready: ${branch.name}`);

  // Roles + permissions
  const roles = new Map<string, string>();
  for (const [name, keys] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { businessId_name: { businessId: business.id, name } },
      update: {},
      create: { businessId: business.id, name, isSystem: true, description: `System role: ${name}` },
    });
    roles.set(name, role.id);

    const permissionIds = await prisma.permission.findMany({
      where: { key: { in: keys } },
      select: { id: true, key: true },
    });
    await prisma.rolePermission.createMany({
      data: permissionIds.map((p) => ({ roleId: role.id, permissionId: p.id })),
      skipDuplicates: true,
    });
    console.log(`Role ready: ${name} (${permissionIds.length} permissions)`);
  }

  // Owner user + staff membership
  const passwordHash = await hash(DEMO.ownerPassword, 12);
  const user = await prisma.user.upsert({
    where: { email: DEMO.ownerEmail },
    update: { name: DEMO.ownerName, passwordHash, active: true, emailVerifiedAt: new Date() },
    create: {
      name: DEMO.ownerName,
      email: DEMO.ownerEmail,
      passwordHash,
      active: true,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.staff.upsert({
    where: { businessId_userId: { businessId: business.id, userId: user.id } },
    update: { roleId: roles.get("Owner")!, branchId: branch.id, status: "ACTIVE" },
    create: {
      businessId: business.id,
      userId: user.id,
      branchId: branch.id,
      roleId: roles.get("Owner")!,
      status: "ACTIVE",
    },
  });
  console.log(`Owner user ready: ${DEMO.ownerEmail} / ${DEMO.ownerPassword}`);

  // Demo welcome notification (clearly demo content).
  const welcomeId = business.id + "-welcome";
  await prisma.notification.upsert({
    where: { id: welcomeId },
    update: {},
    create: {
      id: welcomeId,
      businessId: business.id,
      type: "system",
      title: "Welcome to PAHUNA (demo)",
      body: "This is a demo workspace — explore staff, roles and settings. Everything here is sample data.",
      data: { to: "/" },
    },
  });
  await prisma.notificationRecipient.upsert({
    where: { notificationId_userId: { notificationId: welcomeId, userId: user.id } },
    update: { readAt: null },
    create: { notificationId: welcomeId, userId: user.id },
  });
  console.log("Demo welcome notification ready.");

  // A few demo resources (clearly demo).
  const hall = await prisma.resource.upsert({
    where: { id: branch.id + "-hall-grand" },
    update: {},
    create: {
      id: branch.id + "-hall-grand",
      businessId: business.id,
      branchId: branch.id,
      type: "HALL",
      name: "Grand Ballroom (demo)",
      description: "Demo hall — configure your own in Resources",
      capacity: 300,
      baseRate: 25000,
      amenities: ["Stage", "Projector", "Sound system"],
      sortOrder: 1,
    },
  });
  console.log(`Demo resource ready: ${hall.name}`);

  await prisma.resource.upsert({
    where: { id: branch.id + "-space-lawn" },
    update: {},
    create: {
      id: branch.id + "-space-lawn",
      businessId: business.id,
      branchId: branch.id,
      type: "SPACE",
      name: "Lawn (demo)",
      description: "Demo open-air space — configure your own in Resources",
      capacity: 200,
      baseRate: 15000,
      amenities: ["Open air", "Stage", "Lighting"],
      sortOrder: 2,
    },
  });

  for (const [id, label, seats] of [
    [branch.id + "-table-01", "Table 01 (demo)", 4],
    [branch.id + "-table-02", "Table 02 (demo)", 6],
  ] as const) {
    await prisma.resource.upsert({
      where: { id },
      update: {},
      create: {
        id,
        businessId: business.id,
        branchId: branch.id,
        type: "TABLE",
        name: label,
        capacity: seats,
        sortOrder: 10,
      },
    });
  }

  await prisma.resource.upsert({
    where: { id: branch.id + "-room-101" },
    update: {},
    create: {
      id: branch.id + "-room-101",
      businessId: business.id,
      branchId: branch.id,
      type: "ROOM",
      name: "Room 101 (demo)",
      capacity: 2,
      baseRate: 4000,
      sortOrder: 20,
    },
  });

  await prisma.resource.upsert({
    where: { id: branch.id + "-room-102" },
    update: {},
    create: {
      id: branch.id + "-room-102",
      businessId: business.id,
      branchId: branch.id,
      type: "ROOM",
      name: "Room 102 (demo)",
      capacity: 3,
      baseRate: 5500,
      sortOrder: 21,
    },
  });

  // Demo room types (hotel module).
  for (const [idSuffix, name, capacity, baseRate, amenities] of [
    ["standard", "Standard", 2, 4000, ["WiFi", "AC"]],
    ["deluxe", "Deluxe", 3, 5500, ["WiFi", "AC", "Mini bar"]],
  ] as const) {
    await prisma.roomType.upsert({
      where: { id: business.id + "-roomtype-" + idSuffix },
      update: {},
      create: {
        id: business.id + "-roomtype-" + idSuffix,
        businessId: business.id,
        name: `${name} (demo)`,
        description: `Demo room type — configure your own`,
        capacityAdults: capacity,
        capacityChildren: 1,
        baseRate: baseRate,
        amenities: amenities as string[],
      },
    });
  }
  console.log("Demo resources ready.");

  // Demo event types (venue module).
  for (const [idSuffix, name, capacity, basePrice, color] of [
    ["wedding", "Wedding", 300, 50000, "#e11d48"],
    ["birthday", "Birthday", 150, 20000, "#f59e0b"],
    ["corporate", "Corporate", 120, 30000, "#2563eb"],
  ] as const) {
    await prisma.eventType.upsert({
      where: { id: business.id + "-eventtype-" + idSuffix },
      update: {},
      create: {
        id: business.id + "-eventtype-" + idSuffix,
        businessId: business.id,
        name: `${name} (demo)`,
        description: `Demo event type — configure your own`,
        capacity: capacity,
        basePrice: basePrice,
        color: color,
      },
    });
  }
  console.log("Demo event types ready.");

  // Demo menu (restaurant/cafe module) — clearly demo.
  const starterCategory = await prisma.menuCategory.upsert({
    where: { id: business.id + "-menu-cat-starters" },
    update: {},
    create: {
      id: business.id + "-menu-cat-starters",
      businessId: business.id,
      name: "Starters",
      description: "Demo menu category — configure your own",
      sortOrder: 1,
    },
  });
  const mainCategory = await prisma.menuCategory.upsert({
    where: { id: business.id + "-menu-cat-mains" },
    update: {},
    create: {
      id: business.id + "-menu-cat-mains",
      businessId: business.id,
      name: "Mains",
      description: "Demo menu category — configure your own",
      sortOrder: 2,
    },
  });
  for (const [cat, idSuffix, name, price, desc] of [
    [starterCategory, "paneer-tikka", "Paneer Tikka (demo)", 320, "Demo starter"],
    [starterCategory, "veg-soup", "Hot & Sour Soup (demo)", 180, "Demo starter"],
    [mainCategory, "butter-chicken", "Butter Chicken (demo)", 420, "Demo main"],
    [mainCategory, "dal-makhani", "Dal Makhani (demo)", 260, "Demo main"],
  ] as const) {
    await prisma.menuItem.upsert({
      where: { id: business.id + "-menu-item-" + idSuffix },
      update: {},
      create: {
        id: business.id + "-menu-item-" + idSuffix,
        businessId: business.id,
        branchId: branch.id,
        categoryId: cat.id,
        name,
        description: desc,
        price,
        preparationMinutes: 15,
      },
    });
  }
  console.log("Demo menu ready.");

  console.log("\nSeed complete. Demo login:");
  console.log(`  Business : ${DEMO.businessName}`);
  console.log(`  Email    : ${DEMO.ownerEmail}`);
  console.log(`  Password : ${DEMO.ownerPassword}`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
