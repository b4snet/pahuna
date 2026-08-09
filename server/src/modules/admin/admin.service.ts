import bcrypt from "bcryptjs";
import { PERMISSION_CATALOG, type PermissionKey } from "@pahuna/shared";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";

export interface AuthContextInput {
  userId: string;
  businessId: string;
  roleId: string;
}

const VALID_PERMISSION_KEYS = new Set<PermissionKey>(PERMISSION_CATALOG.map((p) => p.key));

// ------------------------------------------------------------------ staff

export async function listStaff(auth: AuthContextInput) {
  return prisma.staff.findMany({
    where: { businessId: auth.businessId },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      role: { select: { id: true, name: true, isSystem: true } },
      branch: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function createStaff(
  auth: AuthContextInput,
  input: { name: string; email: string; roleId: string; branchId?: string; phone?: string },
  ip: string | null,
) {
  const role = await prisma.role.findFirst({ where: { id: input.roleId, businessId: auth.businessId } });
  if (!role) {
    throw new HttpError(400, "INVALID_ROLE", "The selected role does not exist in this business");
  }
  if (input.branchId) {
    const branch = await prisma.branch.findFirst({ where: { id: input.branchId, businessId: auth.businessId } });
    if (!branch) {
      throw new HttpError(400, "INVALID_BRANCH", "The selected branch does not exist in this business");
    }
  }

  const user = await prisma.user.findUnique({ where: { email: input.email } });
  let userId: string;
  let userCreated = false;
  let temporaryPassword: string | undefined;

  if (user) {
    const alreadyMember = await prisma.staff.findUnique({
      where: { businessId_userId: { businessId: auth.businessId, userId: user.id } },
    });
    if (alreadyMember) {
      throw new HttpError(409, "ALREADY_MEMBER", "This user already belongs to this business");
    }
    userId = user.id;
  } else {
    // No delivery provider yet: generate a temporary password. The admin
    // shares it manually; invite email integration arrives later.
    temporaryPassword = randomPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);
    const created = await prisma.user.create({
      data: { name: input.name, email: input.email, phone: input.phone, passwordHash },
    });
    userId = created.id;
    userCreated = true;
  }

  const staff = await prisma.staff.create({
    data: {
      businessId: auth.businessId,
      userId,
      branchId: input.branchId ?? null,
      roleId: input.roleId,
      status: userCreated ? "INVITED" : "ACTIVE",
    },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "staff.created",
    "staff",
    staff.id,
    { userId, userCreated, roleId: input.roleId },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "staff.created",
    title: "New staff added",
    body: `${input.name} was added to the ${role.name} role.`,
    data: { to: "/staff" },
  });

  const full = await prisma.staff.findUniqueOrThrow({
    where: { id: staff.id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      role: { select: { id: true, name: true, isSystem: true } },
      branch: { select: { id: true, name: true } },
    },
  });

  const result: Record<string, unknown> = { staff: full, userCreated };
  if (userCreated && temporaryPassword && process.env.NODE_ENV === "development") {
    result.temporaryPassword = temporaryPassword;
  }
  return result;
}

export async function updateStaff(
  auth: AuthContextInput,
  staffId: string,
  input: { roleId?: string; branchId?: string | null; status?: "ACTIVE" | "INACTIVE" },
  ip: string | null,
) {
  const staff = await prisma.staff.findFirst({ where: { id: staffId, businessId: auth.businessId } });
  if (!staff) {
    throw new HttpError(404, "STAFF_NOT_FOUND", "Staff member not found");
  }

  if (input.roleId) {
    const role = await prisma.role.findFirst({ where: { id: input.roleId, businessId: auth.businessId } });
    if (!role) {
      throw new HttpError(400, "INVALID_ROLE", "The selected role does not exist in this business");
    }
  }

  const updated = await prisma.staff.update({
    where: { id: staffId },
    data: {
      roleId: input.roleId,
      branchId: input.branchId === null ? null : input.branchId,
      status: input.status,
    },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      role: { select: { id: true, name: true, isSystem: true } },
      branch: { select: { id: true, name: true } },
    },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "staff.updated",
    "staff",
    staffId,
    input,
  );
  return updated;
}

// ------------------------------------------------------------------ roles

export async function listRoles(auth: AuthContextInput) {
  const roles = await prisma.role.findMany({
    where: { businessId: auth.businessId },
    include: {
      permissions: { select: { permission: { select: { key: true } } } },
      _count: { select: { staff: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return roles.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissionKeys: role.permissions.map((rp) => rp.permission.key),
    memberCount: role._count.staff,
  }));
}

export async function createRole(
  auth: AuthContextInput,
  input: { name: string; description?: string; permissions?: string[] },
  ip: string | null,
) {
  if (input.permissions) {
    const unknown = input.permissions.filter((key) => !VALID_PERMISSION_KEYS.has(key as PermissionKey));
    if (unknown.length > 0) {
      throw new HttpError(400, "UNKNOWN_PERMISSIONS", `Unknown permissions: ${unknown.join(", ")}`);
    }
  }

  try {
    const role = await prisma.$transaction(async (tx) => {
      const created = await tx.role.create({
        data: { businessId: auth.businessId, name: input.name, description: input.description },
      });
      if (input.permissions && input.permissions.length > 0) {
        const permissions = await tx.permission.findMany({
          where: { key: { in: input.permissions } },
          select: { id: true },
        });
        await tx.rolePermission.createMany({
          data: permissions.map((p) => ({ roleId: created.id, permissionId: p.id })),
        });
      }
      return created;
    });
    await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
      "role.created",
      "role",
      role.id,
      input,
    );
    await notifyBusiness({
      businessId: auth.businessId,
      type: "role.created",
      title: "New role created",
      body: `The ${role.name} role was created.`,
      data: { to: "/roles" },
    });
    return role;
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unique constraint")) {
      throw new HttpError(409, "ROLE_EXISTS", "A role with this name already exists");
    }
    throw error;
  }
}

export async function updateRole(
  auth: AuthContextInput,
  roleId: string,
  input: { name?: string; description?: string | null },
  ip: string | null,
) {
  const role = await prisma.role.findFirst({ where: { id: roleId, businessId: auth.businessId } });
  if (!role) {
    throw new HttpError(404, "ROLE_NOT_FOUND", "Role not found");
  }

  const updated = await prisma.role.update({
    where: { id: roleId },
    data: {
      name: input.name,
      description: input.description === null ? null : input.description,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "role.updated",
    "role",
    roleId,
    input,
  );
  return updated;
}

export async function setRolePermissions(
  auth: AuthContextInput,
  roleId: string,
  permissionKeys: string[],
  ip: string | null,
) {
  const role = await prisma.role.findFirst({ where: { id: roleId, businessId: auth.businessId } });
  if (!role) {
    throw new HttpError(404, "ROLE_NOT_FOUND", "Role not found");
  }
  if (role.name === "Owner") {
    throw new HttpError(400, "PROTECTED_ROLE", "The Owner role permissions cannot be modified");
  }

  const unknown = permissionKeys.filter((key) => !VALID_PERMISSION_KEYS.has(key as PermissionKey));
  if (unknown.length > 0) {
    throw new HttpError(400, "UNKNOWN_PERMISSIONS", `Unknown permissions: ${unknown.join(", ")}`);
  }

  const permissions = await prisma.permission.findMany({
    where: { key: { in: permissionKeys } },
    select: { id: true },
  });

  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId } }),
    prisma.rolePermission.createMany({
      data: permissions.map((p) => ({ roleId, permissionId: p.id })),
    }),
  ]);

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "role.permissions_updated",
    "role",
    roleId,
    { permissionKeys },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "role.permissions_updated",
    title: "Permissions updated",
    body: `Permissions for ${role.name} were changed.`,
    data: { to: "/roles" },
  });

  return listRoles(auth);
}

// ------------------------------------------------------------------ permissions

export function listPermissions() {
  return PERMISSION_CATALOG;
}

function randomPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let value = "";
  for (let i = 0; i < 12; i += 1) {
    value += chars[Math.floor(Math.random() * chars.length)];
  }
  return value;
}
