import { prisma } from "../../prisma/client.js";
import type { BookingStatus } from "@prisma/client";
import type { AuthContextInput } from "../catalog/catalog.service.js";
import { financeSummary } from "../finance/finance.service.js";
import type {
  ReportBookings,
  ReportCustomers,
  ReportExportQuery,
  ReportMenu,
  ReportOverview,
  ReportRangeQuery,
  ReportResources,
  ReportRevenue,
  ResourceUtilization,
} from "@pahuna/shared";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const ACTIVE_BOOKING_STATUS = { notIn: ["CANCELLED", "REJECTED", "NO_SHOW"] as BookingStatus[] };

// ------------------------------------------------------------------ helpers

function rangeStart(range: string): Date {
  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : 365;
  return new Date(Date.now() - days * DAY_MS);
}

function defaultGroupBy(range: string): string {
  return range === "7d" || range === "30d" ? "day" : range === "90d" ? "week" : "month";
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function keyOf(d: Date, groupBy: string): string {
  const t = new Date(d);
  if (groupBy === "month") return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`;
  if (groupBy === "week") {
    t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  }
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

function labelOf(key: string, groupBy: string): string {
  if (groupBy === "month") {
    const [y, m] = key.split("-").map(Number);
    return `${MONTHS[m - 1]} ${y}`;
  }
  const [, m, d] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

function generateKeys(start: Date, now: Date, groupBy: string): string[] {
  const keys: string[] = [];
  const cur = new Date(now);
  if (groupBy === "month") {
    cur.setDate(1);
    cur.setHours(0, 0, 0, 0);
    while (cur >= start) {
      keys.push(keyOf(cur, groupBy));
      cur.setMonth(cur.getMonth() - 1);
    }
  } else if (groupBy === "week") {
    cur.setDate(cur.getDate() - ((cur.getDay() + 6) % 7));
    cur.setHours(0, 0, 0, 0);
    while (cur >= start) {
      keys.push(keyOf(cur, groupBy));
      cur.setDate(cur.getDate() - 7);
    }
  } else {
    cur.setHours(0, 0, 0, 0);
    while (cur >= start) {
      keys.push(keyOf(cur, groupBy));
      cur.setDate(cur.getDate() - 1);
    }
  }
  return keys.reverse();
}

function paymentBranch(branchId?: string) {
  return branchId
    ? { OR: [{ booking: { branchId } }, { order: { branchId } }] }
    : undefined;
}

function branchWhere(branchId?: string) {
  return branchId ? { branchId } : undefined;
}

function topAggregate(
  rows: { name: string; quantity: number; unitPrice: number }[],
  take = 10,
): { name: string; quantity: number; revenue: number }[] {
  const byName = new Map<string, { quantity: number; revenue: number }>();
  for (const r of rows) {
    const cur = byName.get(r.name) ?? { quantity: 0, revenue: 0 };
    cur.quantity += r.quantity;
    cur.revenue += r.quantity * r.unitPrice;
    byName.set(r.name, cur);
  }
  return [...byName.entries()]
    .map(([name, v]) => ({ name, quantity: v.quantity, revenue: v.revenue }))
    .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity)
    .slice(0, take);
}

function escapeCsv(v: string | number | null | undefined): string {
  if (typeof v === "number") return String(v);
  const s = String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(headers: string[], rows: (string | number | null)[][]): string {
  return [
    headers.map((h) => escapeCsv(h)).join(","),
    ...rows.map((r) => r.map((c) => escapeCsv(c)).join(",")),
  ].join("\r\n");
}

// --------------------------------------------------------------- datasets

export async function overview(auth: AuthContextInput, q: ReportRangeQuery): Promise<ReportOverview> {
  const start = rangeStart(q.range);
  const now = new Date();
  const groupBy = q.groupBy ?? defaultGroupBy(q.range);
  const pb = paymentBranch(q.branchId);
  const bw = branchWhere(q.branchId);

  const [payments, bookings, orders] = await Promise.all([
    prisma.payment.findMany({
      where: { businessId: auth.businessId, status: "SUCCESS", receivedAt: { gte: start }, ...(pb ?? {}) },
      select: { amount: true, receivedAt: true },
    }),
    prisma.booking.findMany({
      where: { businessId: auth.businessId, createdAt: { gte: start }, ...(bw ?? {}) },
      select: { createdAt: true },
    }),
    prisma.order.findMany({
      where: { businessId: auth.businessId, createdAt: { gte: start }, ...(bw ?? {}) },
      select: { createdAt: true },
    }),
  ]);

  const keys = generateKeys(start, now, groupBy);
  const totals = new Map(keys.map((k) => [k, { collected: 0, bookings: 0, orders: 0 }]));
  for (const p of payments) {
    const t = totals.get(keyOf(p.receivedAt ?? now, groupBy));
    if (t) t.collected += p.amount;
  }
  for (const b of bookings) {
    const t = totals.get(keyOf(b.createdAt, groupBy));
    if (t) t.bookings += 1;
  }
  for (const o of orders) {
    const t = totals.get(keyOf(o.createdAt, groupBy));
    if (t) t.orders += 1;
  }

  const summary = await financeSummary(auth, q.branchId ? { branchId: q.branchId } : undefined);
  const customers = await prisma.customer.count({ where: { businessId: auth.businessId } });

  return {
    range: q.range,
    groupBy,
    points: keys.map((k) => {
      const t = totals.get(k)!;
      return { period: k, label: labelOf(k, groupBy), ...t };
    }),
    kpis: {
      collected: summary.collected,
      refunded: summary.refunded,
      outstanding: summary.outstanding,
      deposits: summary.deposits,
      bookings: bookings.length,
      orders: orders.length,
      customers,
    },
  };
}

export async function revenue(auth: AuthContextInput, q: ReportRangeQuery): Promise<ReportRevenue> {
  const start = rangeStart(q.range);
  const pb = paymentBranch(q.branchId);
  const where = {
    businessId: auth.businessId,
    status: "SUCCESS" as const,
    receivedAt: { gte: start },
    ...(pb ?? {}),
  };

  const [byMethod, bookingPay, orderPay, summary] = await Promise.all([
    prisma.payment.groupBy({
      by: ["method"],
      where,
      _sum: { amount: true },
      _count: true,
    }),
    prisma.payment.aggregate({
      where: { ...where, bookingId: { not: null } },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.payment.aggregate({
      where: { ...where, orderId: { not: null } },
      _sum: { amount: true },
      _count: true,
    }),
    financeSummary(auth, q.branchId ? { branchId: q.branchId } : undefined),
  ]);

  return {
    collected: summary.collected,
    refunded: summary.refunded,
    outstanding: summary.outstanding,
    deposits: summary.deposits,
    byMethod: byMethod.map((m) => ({
      method: m.method,
      amount: m._sum.amount ?? 0,
      count: m._count,
    })),
    bySource: [
      { source: "BOOKING", amount: bookingPay._sum.amount ?? 0, count: bookingPay._count },
      { source: "ORDER", amount: orderPay._sum.amount ?? 0, count: orderPay._count },
    ],
  };
}

export async function bookings(auth: AuthContextInput, q: ReportRangeQuery): Promise<ReportBookings> {
  const start = rangeStart(q.range);
  const rows = await prisma.booking.findMany({
    where: { businessId: auth.businessId, createdAt: { gte: start }, ...(branchWhere(q.branchId) ?? {}) },
    select: { type: true, status: true, totalAmount: true },
  });

  const byType = new Map<string, { count: number; amount: number }>();
  const byStatus = new Map<string, number>();
  for (const r of rows) {
    const t = byType.get(r.type) ?? { count: 0, amount: 0 };
    t.count += 1;
    t.amount += r.totalAmount;
    byType.set(r.type, t);
    byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);
  }

  const cancelled = rows.filter((r) => r.status === "CANCELLED").length;
  const completed = rows.filter((r) => r.status === "COMPLETED").length;

  return {
    total: rows.length,
    cancelled,
    completed,
    cancelledRate: rows.length > 0 ? Number((cancelled / rows.length).toFixed(4)) : 0,
    byType: [...byType.entries()].map(([type, v]) => ({ type, count: v.count, amount: v.amount })),
    byStatus: [...byStatus.entries()].map(([status, count]) => ({ status, count })),
  };
}

export async function customers(auth: AuthContextInput, q: ReportRangeQuery): Promise<ReportCustomers> {
  const start = rangeStart(q.range);
  const pb = paymentBranch(q.branchId);

  const [total, newInRange, topPayments] = await Promise.all([
    prisma.customer.count({ where: { businessId: auth.businessId } }),
    prisma.customer.count({ where: { businessId: auth.businessId, createdAt: { gte: start } } }),
    prisma.payment.groupBy({
      by: ["customerId"],
      where: {
        businessId: auth.businessId,
        status: "SUCCESS",
        customerId: { not: null },
        receivedAt: { gte: start },
        ...(pb ?? {}),
      },
      _sum: { amount: true },
      _count: true,
      orderBy: { _sum: { amount: "desc" } },
      take: 10,
    }),
  ]);

  const ids = topPayments.map((p) => p.customerId).filter((id): id is string => id !== null);
  const detailRows = ids.length
    ? await prisma.customer.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true, phone: true, _count: { select: { bookings: true, orders: true } } },
      })
    : [];
  const byId = new Map(detailRows.map((c) => [c.id, c]));

  return {
    total,
    newInRange,
    topCustomers: topPayments.map((p) => {
      const c = byId.get(p.customerId!);
      return {
        id: p.customerId!,
        name: c?.name ?? "Unknown",
        phone: c?.phone ?? null,
        bookings: c?._count.bookings ?? 0,
        orders: c?._count.orders ?? 0,
        spent: p._sum.amount ?? 0,
      };
    }),
  };
}

export async function resources(auth: AuthContextInput, q: ReportRangeQuery): Promise<ReportResources> {
  const start = rangeStart(q.range);
  const now = new Date();
  const rangeHours = Math.max(1, (now.getTime() - start.getTime()) / HOUR_MS);
  const bw = branchWhere(q.branchId);

  const [resourceRows, usageRows] = await Promise.all([
    prisma.resource.findMany({
      where: { businessId: auth.businessId, active: true, ...(bw ?? {}) },
      select: { id: true, name: true, type: true, branchId: true },
    }),
    prisma.bookingResource.findMany({
      where: {
        booking: { businessId: auth.businessId, status: ACTIVE_BOOKING_STATUS, ...(bw ?? {}) },
        OR: [{ startAt: { lt: now }, endAt: { gte: start } }],
      },
      select: { resourceId: true, startAt: true, endAt: true, price: true },
    }),
  ]);

  const branchNames = new Map<string, string>();
  if (resourceRows.length) {
    const branchIds = [...new Set(resourceRows.map((r) => r.branchId))];
    const branches = await prisma.branch.findMany({ where: { id: { in: branchIds } }, select: { id: true, name: true } });
    for (const b of branches) branchNames.set(b.id, b.name);
  }

  const acc = new Map<string, { bookedHours: number; revenue: number }>();
  for (const u of usageRows) {
    const overlapStart = new Date(Math.max(u.startAt.getTime(), start.getTime()));
    const overlapEnd = new Date(Math.min(u.endAt.getTime(), now.getTime()));
    if (overlapEnd <= overlapStart) continue;
    const cur = acc.get(u.resourceId) ?? { bookedHours: 0, revenue: 0 };
    cur.bookedHours += (overlapEnd.getTime() - overlapStart.getTime()) / HOUR_MS;
    cur.revenue += u.price ?? 0;
    acc.set(u.resourceId, cur);
  }

  const out = resourceRows.map<ResourceUtilization>((r) => {
    const a = acc.get(r.id);
    const bookedHours = a?.bookedHours ?? 0;
    const utilization = Math.min(1, bookedHours / rangeHours);
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      branch: branchNames.get(r.branchId) ?? "—",
      bookedHours: Math.round(bookedHours * 100) / 100,
      availableHours: Math.round(rangeHours * 100) / 100,
      utilization: Math.round(utilization * 10000) / 10000,
      revenue: a?.revenue ?? 0,
    };
  });

  return { rangeHours: Math.round(rangeHours * 100) / 100, resources: out.sort((a, b) => b.utilization - a.utilization) };
}

export async function menu(auth: AuthContextInput, q: ReportRangeQuery): Promise<ReportMenu> {
  const start = rangeStart(q.range);
  const bw = branchWhere(q.branchId);

  const [orderItems, bookingServices] = await Promise.all([
    prisma.orderItem.findMany({
      where: {
        order: { businessId: auth.businessId, status: { not: "CANCELLED" }, createdAt: { gte: start }, ...(bw ?? {}) },
      },
      select: { name: true, quantity: true, unitPrice: true },
    }),
    prisma.bookingService.findMany({
      where: { booking: { businessId: auth.businessId, status: ACTIVE_BOOKING_STATUS, createdAt: { gte: start }, ...(bw ?? {}) } },
      select: { quantity: true, unitPrice: true, service: { select: { name: true } } },
    }),
  ]);

  const bookingPackages = await prisma.bookingPackage.findMany({
    where: { booking: { businessId: auth.businessId, status: ACTIVE_BOOKING_STATUS, createdAt: { gte: start }, ...(bw ?? {}) } },
    select: { packageId: true, quantity: true, price: true },
  });
  const packageIds = [...new Set(bookingPackages.map((p) => p.packageId))];
  const packageNames = packageIds.length
    ? await prisma.package.findMany({ where: { id: { in: packageIds } }, select: { id: true, name: true } })
    : [];
  const packageNameById = new Map(packageNames.map((p) => [p.id, p.name]));

  return {
    topItems: topAggregate(orderItems),
    topServices: topAggregate(
      bookingServices.map((s) => ({ name: s.service.name, quantity: s.quantity, unitPrice: s.unitPrice })),
    ),
    topPackages: topAggregate(
      bookingPackages.map((p) => ({
        name: packageNameById.get(p.packageId) ?? "Package",
        quantity: p.quantity,
        unitPrice: p.price,
      })),
    ),
  };
}

// ---------------------------------------------------------------- export

export async function exportDataset(
  auth: AuthContextInput,
  q: ReportExportQuery,
): Promise<{ filename: string; csv: string }> {
  const range = q.range;
  let csv = "";
  const filename = `pahuna-${q.dataset}-${range}.csv`;

  switch (q.dataset) {
    case "overview": {
      const r = await overview(auth, { range, branchId: q.branchId });
      csv = toCsv(
        ["period", "label", "collected", "bookings", "orders"],
        r.points.map((p) => [p.period, p.label, p.collected, p.bookings, p.orders]),
      );
      break;
    }
    case "revenue": {
      const r = await revenue(auth, { range, branchId: q.branchId });
      csv = toCsv(
        ["kind", "name", "amount", "count"],
        [
          ...r.byMethod.map((m) => ["METHOD", m.method, m.amount, m.count] ),
          ...r.bySource.map((s) => ["SOURCE", s.source, s.amount, s.count] ),
        ],
      );
      break;
    }
    case "bookings": {
      const r = await bookings(auth, { range, branchId: q.branchId });
      csv = toCsv(
        ["kind", "name", "count", "amount"],
        [
          ...r.byType.map((t) => ["TYPE", t.type, t.count, t.amount] ),
          ...r.byStatus.map((s) => ["STATUS", s.status, s.count, null] ),
        ],
      );
      break;
    }
    case "customers": {
      const r = await customers(auth, { range, branchId: q.branchId });
      csv = toCsv(
        ["name", "phone", "bookings", "orders", "spent"],
        r.topCustomers.map((c) => [c.name, c.phone, c.bookings, c.orders, c.spent]),
      );
      break;
    }
    case "resources": {
      const r = await resources(auth, { range, branchId: q.branchId });
      csv = toCsv(
        ["name", "type", "branch", "bookedHours", "availableHours", "utilization", "revenue"],
        r.resources.map((x) => [x.name, x.type, x.branch, x.bookedHours, x.availableHours, x.utilization, x.revenue]),
      );
      break;
    }
    case "menu": {
      const r = await menu(auth, { range, branchId: q.branchId });
      csv = toCsv(
        ["kind", "name", "quantity", "revenue"],
        [
          ...r.topItems.map((i) => ["ITEM", i.name, i.quantity, i.revenue] ),
          ...r.topServices.map((s) => ["SERVICE", s.name, s.quantity, s.revenue] ),
          ...r.topPackages.map((p) => ["PACKAGE", p.name, p.quantity, p.revenue] ),
        ],
      );
      break;
    }
  }

  return { filename, csv };
}
