import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import type { AuthContextInput } from "../catalog/catalog.service.js";

// ------------------------------------------------------------------ categories

export async function listMenuCategories(auth: AuthContextInput) {
  const categories = await prisma.menuCategory.findMany({
    where: { businessId: auth.businessId },
    include: { _count: { select: { items: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return categories.map(({ _count, ...category }) => ({
    ...category,
    itemCount: _count.items,
  }));
}

export async function createMenuCategory(
  auth: AuthContextInput,
  input: { name: string; description?: string; sortOrder?: number; active?: boolean },
  ip: string | null,
) {
  const category = await prisma.menuCategory.create({
    data: {
      businessId: auth.businessId,
      name: input.name,
      description: input.description,
      sortOrder: input.sortOrder,
      active: input.active ?? true,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "menu.category_created",
    "menu_category",
    category.id,
    input,
  );
  return category;
}

export async function updateMenuCategory(
  auth: AuthContextInput,
  categoryId: string,
  input: { name?: string; description?: string | null; sortOrder?: number; active?: boolean },
  ip: string | null,
) {
  const existing = await prisma.menuCategory.findFirst({
    where: { id: categoryId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  const category = await prisma.menuCategory.update({
    where: { id: categoryId },
    data: {
      name: input.name,
      description: input.description === null ? null : input.description,
      sortOrder: input.sortOrder,
      active: input.active,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "menu.category_updated",
    "menu_category",
    categoryId,
    input,
  );
  return category;
}

export async function deleteMenuCategory(auth: AuthContextInput, categoryId: string, ip: string | null) {
  const existing = await prisma.menuCategory.findFirst({
    where: { id: categoryId, businessId: auth.businessId },
    include: { _count: { select: { items: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }
  if (existing._count.items > 0) {
    throw new HttpError(409, "CATEGORY_IN_USE", "Move or remove its items before deleting this category");
  }

  await prisma.menuCategory.delete({ where: { id: categoryId } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "menu.category_deleted",
    "menu_category",
    categoryId,
    {},
  );
  return { ok: true };
}

// ------------------------------------------------------------------ items

export async function listMenuItems(
  auth: AuthContextInput,
  query: { search?: string; categoryId?: string; available?: string; branchId?: string; limit?: number },
) {
  const search = query.search?.trim();
  const where: Prisma.MenuItemWhereInput = { businessId: auth.businessId };
  if (search) {
    where.name = { contains: search, mode: "insensitive" };
  }
  if (query.categoryId) {
    where.categoryId = query.categoryId;
  }
  if (query.available === "true") {
    where.available = true;
  } else if (query.available === "false") {
    where.available = false;
  }
  if (query.branchId) {
    where.branchId = query.branchId;
  }

  const items = await prisma.menuItem.findMany({
    where,
    include: {
      category: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
    },
    orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
    take: Math.min(Math.max(query.limit ?? 200, 1), 200),
  });
  return items.map(({ branch, ...item }) => ({ ...item, branch }));
}

export async function createMenuItem(
  auth: AuthContextInput,
  input: {
    name: string;
    categoryId: string;
    branchId?: string | null;
    description?: string;
    price: number;
    available?: boolean;
    preparationMinutes?: number | null;
    sortOrder?: number;
  },
  ip: string | null,
) {
  await assertCategory(auth, input.categoryId);
  if (input.branchId) {
    await assertBranch(auth, input.branchId);
  }

  const item = await prisma.menuItem.create({
    data: {
      businessId: auth.businessId,
      name: input.name,
      categoryId: input.categoryId,
      branchId: input.branchId,
      description: input.description,
      price: input.price,
      available: input.available ?? true,
      preparationMinutes: input.preparationMinutes,
      sortOrder: input.sortOrder,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "menu.item_created",
    "menu_item",
    item.id,
    input,
  );
  return item;
}

export async function updateMenuItem(
  auth: AuthContextInput,
  itemId: string,
  input: {
    name?: string;
    categoryId?: string;
    branchId?: string | null;
    description?: string | null;
    price?: number;
    available?: boolean;
    preparationMinutes?: number | null;
    sortOrder?: number;
  },
  ip: string | null,
) {
  const existing = await prisma.menuItem.findFirst({
    where: { id: itemId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "ITEM_NOT_FOUND", "Menu item not found");
  }

  const newCategoryId = input.categoryId ?? existing.categoryId;
  await assertCategory(auth, newCategoryId);

  const newBranchId = input.branchId === undefined ? existing.branchId : input.branchId;
  if (newBranchId) {
    await assertBranch(auth, newBranchId);
  }

  const item = await prisma.menuItem.update({
    where: { id: itemId },
    data: {
      name: input.name,
      categoryId: input.categoryId,
      branchId: input.branchId === undefined ? undefined : input.branchId,
      description: input.description === null ? null : input.description,
      price: input.price,
      available: input.available,
      preparationMinutes: input.preparationMinutes === null ? null : input.preparationMinutes,
      sortOrder: input.sortOrder,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "menu.item_updated",
    "menu_item",
    itemId,
    input,
  );
  return item;
}

export async function deleteMenuItem(auth: AuthContextInput, itemId: string, ip: string | null) {
  const existing = await prisma.menuItem.findFirst({
    where: { id: itemId, businessId: auth.businessId },
    include: { _count: { select: { orderItems: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "ITEM_NOT_FOUND", "Menu item not found");
  }
  if (existing._count.orderItems > 0) {
    throw new HttpError(409, "ITEM_IN_USE", "This item is on past orders and cannot be deleted");
  }

  await prisma.menuItem.delete({ where: { id: itemId } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "menu.item_deleted",
    "menu_item",
    itemId,
    {},
  );
  return { ok: true };
}

// ------------------------------------------------------------------ helpers

async function assertCategory(auth: AuthContextInput, categoryId: string | null | undefined) {
  if (!categoryId) return;
  const category = await prisma.menuCategory.findFirst({
    where: { id: categoryId, businessId: auth.businessId },
  });
  if (!category) {
    throw new HttpError(400, "INVALID_CATEGORY", "The selected category does not exist in this business");
  }
}

async function assertBranch(auth: AuthContextInput, branchId: string | null | undefined) {
  if (!branchId) return;
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, businessId: auth.businessId },
  });
  if (!branch) {
    throw new HttpError(400, "INVALID_BRANCH", "The selected branch does not exist in this business");
  }
}
