import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { PERMISSION_CATALOG, SYSTEM_ROLES, type AuthSessionUser, type BusinessConfig } from "@pahuna/shared";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { generateRefreshToken, generateResetToken, sessionTtlDays, signAccessToken } from "../../utils/tokens.js";

const BCRYPT_ROUNDS = 12;

type StaffInclude = Prisma.StaffGetPayload<{
  include: { user: true; role: true; branch: true; business: true };
}>;

export interface AuthContextInput {
  userId: string;
  businessId: string;
  roleId: string;
}

async function ensurePermissions(): Promise<void> {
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
}

export async function loadPermissionKeys(roleId: string): Promise<string[]> {
  const role = await prisma.role.findUnique({ where: { id: roleId }, select: { name: true } });
  if (!role) return [];
  if (role.name === "Owner") {
    return PERMISSION_CATALOG.map((p) => p.key);
  }
  const rows = await prisma.rolePermission.findMany({
    where: { roleId },
    select: { permission: { select: { key: true } } },
  });
  return rows.map((row) => row.permission.key);
}

function serialize(staff: StaffInclude, permissions: string[]): AuthSessionUser {
  return {
    user: {
      id: staff.user.id,
      name: staff.user.name,
      email: staff.user.email,
      phone: staff.user.phone,
    },
    staff: {
      id: staff.id,
      roleId: staff.roleId,
      branchId: staff.branchId,
      status: staff.status,
    },
    role: {
      id: staff.role.id,
      name: staff.role.name,
      isSystem: staff.role.isSystem,
    },
    business: {
      id: staff.business.id,
      name: staff.business.name,
      slug: staff.business.slug,
      businessType: staff.business.businessType,
      currency: staff.business.currency,
      timezone: staff.business.timezone,
      status: staff.business.status,
      config: staff.business.config as BusinessConfig | null,
    },
    branch: staff.branch
      ? { id: staff.branch.id, name: staff.branch.name, address: staff.branch.address }
      : null,
    permissions,
  };
}

async function findActiveStaff(userId: string): Promise<StaffInclude> {
  const staff = await prisma.staff.findFirst({
    where: { userId, status: "ACTIVE" },
    include: { user: true, role: true, branch: true, business: true },
  });
  if (!staff) {
    throw new HttpError(401, "NO_ACTIVE_MEMBERSHIP", "No active staff membership found for this account");
  }
  return staff;
}

async function issueTokens(staff: StaffInclude, ip: string | null, userAgent: string | null) {
  const pair = generateRefreshToken();
  const session = await prisma.session.create({
    data: {
      userId: staff.userId,
      refreshTokenHash: pair.hash,
      expiresAt: sessionTtlDays(),
      ip,
      userAgent,
    },
  });
  const accessToken = signAccessToken({
    sub: staff.userId,
    sid: session.id,
    businessId: staff.businessId,
    roleId: staff.roleId,
  });
  const permissions = await loadPermissionKeys(staff.roleId);
  return { accessToken, refreshToken: pair.token, user: serialize(staff, permissions) };
}

async function pruneSessions(): Promise<void> {
  try {
    await prisma.session.deleteMany({
      where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { not: null } }] },
    });
  } catch (error) {
    console.error("Session prune failed:", error);
  }
}

export async function login(email: string, password: string, ip: string | null, userAgent: string | null) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }
  if (!user.active) {
    throw new HttpError(403, "ACCOUNT_DISABLED", "This account is disabled");
  }

  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (!passwordOk) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  const staff = await findActiveStaff(user.id);
  if (staff.business.status === "SUSPENDED") {
    throw new HttpError(403, "BUSINESS_INACTIVE", "This business is not active");
  }

  const result = await issueTokens(staff, ip, userAgent);
  await makeAudit({ businessId: staff.businessId, userId: user.id }, ip)(
    "auth.login",
    "session",
    "auth",
    { roleId: staff.roleId },
  );
  void pruneSessions();
  return result;
}

export async function register(
  input: {
    name: string;
    email: string;
    password: string;
    businessName: string;
    businessType: string;
  },
  ip: string | null,
  userAgent: string | null,
) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new HttpError(409, "EMAIL_TAKEN", "An account with this email already exists");
  }

  await ensurePermissions();

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const slug = `${slugify(input.businessName)}-${randomSuffix()}`;

  const created = await prisma.$transaction(async (tx) => {
    const business = await tx.business.create({
      data: {
        name: input.businessName,
        slug,
        businessType: input.businessType as Prisma.BusinessCreateInput["businessType"],
        status: "TRIAL",
        currency: "INR",
        timezone: "Asia/Kolkata",
        config: { onboardingCompleted: false, modules: { restaurant: false, hotel: false, venue: true } },
      },
    });

    const user = await tx.user.create({
      data: { name: input.name, email: input.email, passwordHash },
    });

    const roleIds = new Map<string, string>();
    for (const [name, def] of Object.entries(SYSTEM_ROLES)) {
      const role = await tx.role.create({
        data: { businessId: business.id, name, isSystem: true, description: def.description },
      });
      roleIds.set(name, role.id);
      const permissions = await tx.permission.findMany({
        where: { key: { in: def.permissions } },
        select: { id: true },
      });
      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
        });
      }
    }

    const ownerRole = roleIds.get("Owner");
    if (!ownerRole) {
      throw new Error("Owner role missing");
    }

    const branch = await tx.branch.create({
      data: { businessId: business.id, name: "Main Branch" },
    });

    await tx.staff.create({
      data: {
        businessId: business.id,
        userId: user.id,
        branchId: branch.id,
        roleId: ownerRole,
        status: "ACTIVE",
      },
    });

    return {
      userId: user.id,
      businessId: business.id,
      ownerRoleId: ownerRole,
      mainBranchId: branch.id,
    };
  });

  const { userId, businessId, ownerRoleId, mainBranchId } = created;

  const pair = generateRefreshToken();
  const session = await prisma.session.create({
    data: {
      userId,
      refreshTokenHash: pair.hash,
      expiresAt: sessionTtlDays(),
      ip,
      userAgent,
    },
  });
  const accessToken = signAccessToken({ sub: userId, sid: session.id, businessId, roleId: ownerRoleId });

  const staff = await prisma.staff.findFirstOrThrow({
    where: { businessId, userId },
    include: { user: true, role: true, branch: true, business: true },
  });
  const permissions = await loadPermissionKeys(ownerRoleId);

  await makeAudit({ businessId, userId }, ip)("business.register", "business", businessId, {
    branchId: mainBranchId,
  });

  return { accessToken, refreshToken: pair.token, user: serialize(staff, permissions) };
}

export async function refresh(refreshToken: string, ip: string | null, userAgent: string | null) {
  const hash = hashRefresh(refreshToken);
  const session = await prisma.session.findFirst({
    where: { refreshTokenHash: hash },
  });
  if (!session) {
    throw new HttpError(401, "INVALID_REFRESH_TOKEN", "Invalid refresh token");
  }
  if (session.revokedAt) {
    throw new HttpError(401, "SESSION_REVOKED", "This session has been revoked");
  }
  if (session.expiresAt < new Date()) {
    throw new HttpError(401, "SESSION_EXPIRED", "This session has expired");
  }

  const staff = await findActiveStaff(session.userId);
  if (staff.business.status === "SUSPENDED") {
    throw new HttpError(403, "BUSINESS_INACTIVE", "This business is not active");
  }

  // Rotate the refresh token.
  const pair = generateRefreshToken();
  await prisma.session.update({
    where: { id: session.id },
    data: { refreshTokenHash: pair.hash, expiresAt: sessionTtlDays(), ip, userAgent },
  });

  const accessToken = signAccessToken({
    sub: session.userId,
    sid: session.id,
    businessId: staff.businessId,
    roleId: staff.roleId,
  });
  const permissions = await loadPermissionKeys(staff.roleId);
  return { accessToken, refreshToken: pair.token, user: serialize(staff, permissions) };
}

export async function logout(sessionId: string, ip: string | null): Promise<void> {
  await prisma.session.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  });
  await makeAudit({ businessId: "system", userId: "system" }, ip)("auth.logout", "session", sessionId);
}

export async function me(auth: AuthContextInput) {
  const staff = await prisma.staff.findUnique({
    where: { businessId_userId: { businessId: auth.businessId, userId: auth.userId } },
    include: { user: true, role: true, branch: true, business: true },
  });
  if (!staff) {
    throw new HttpError(401, "STAFF_NOT_FOUND", "Staff membership not found");
  }
  const permissions = await loadPermissionKeys(staff.roleId);
  return serialize(staff, permissions);
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const pair = generateResetToken();
    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: pair.hash, expiresAt: new Date(Date.now() + 60 * 60_000) },
    });
    // Delivery provider integration lands later. In development the token is
    // returned so the flow can be exercised end-to-end; never in production.
    if (process.env.NODE_ENV === "development") {
      return { ok: true, resetToken: pair.token };
    }
  }
  return { ok: true };
}

export async function resetPassword(token: string, newPassword: string) {
  const hash = hashRefresh(token);
  const reset = await prisma.passwordResetToken.findFirst({ where: { tokenHash: hash } });
  if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
    throw new HttpError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or has expired");
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await prisma.$transaction([
    prisma.user.update({ where: { id: reset.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
    prisma.session.updateMany({ where: { userId: reset.userId }, data: { revokedAt: new Date() } }),
  ]);
  return { ok: true };
}

function hashRefresh(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "business"
  );
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}
