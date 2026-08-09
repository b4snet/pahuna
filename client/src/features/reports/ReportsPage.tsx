import { useState } from "react";
import { useSearchParams } from "react-router";
import {
  BarChart3,
  CalendarDays,
  Download,
  Landmark,
  Package,
  TrendingUp,
  Users,
  UserRound,
  Boxes,
  ReceiptText,
} from "lucide-react";
import { can } from "../../lib/permissions";
import { formatMoney } from "../../lib/utils";
import { useAuthStore } from "../../lib/auth-store";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { PageLoader } from "../../components/ui/Spinner";
import { Select } from "../../components/ui/Select";
import { cn } from "../../lib/utils";
import {
  exportReport,
  useBusinessDetails,
  useReportBookings,
  useReportCustomers,
  useReportMenu,
  useReportOverview,
  useReportResources,
  useReportRevenue,
  type ReportParams,
} from "./useReports";

type Tab = "overview" | "revenue" | "bookings" | "customers" | "resources" | "menu";

const RANGES: [string, string][] = [
  ["7d", "7 days"],
  ["30d", "30 days"],
  ["90d", "90 days"],
  ["12m", "12 months"],
];

const PALETTE = [
  "#4f46e5",
  "#14b8a6",
  "#f59e0b",
  "#0ea5e9",
  "#f43f5e",
  "#8b5cf6",
  "#10b981",
  "#06b6d4",
  "#f97316",
  "#64748b",
];

const statusTone: Record<string, BadgeTone> = {
  PENDING: "warning",
  CONFIRMED: "info",
  CHECKED_IN: "success",
  COMPLETED: "success",
  CANCELLED: "neutral",
  NO_SHOW: "danger",
  REJECTED: "neutral",
};

function KpiCard({
  label,
  value,
  hint,
  currency,
}: {
  label: string;
  value: number;
  hint?: string;
  currency: string;
}) {
  return (
    <Card className="p-4">
      <p className="text-sm font-medium text-ink-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{formatMoney(value, currency)}</p>
      {hint ? <p className="mt-1 text-xs text-ink-faint">{hint}</p> : null}
    </Card>
  );
}

function CountCard({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm font-medium text-ink-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-faint">{hint}</p> : null}
    </Card>
  );
}

function BarChart({
  data,
  format,
  labelEvery = 1,
  height = 160,
}: {
  data: { label: string; value: number }[];
  format: (value: number) => string;
  labelEvery?: number;
  height?: number;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-1.5 pt-6" style={{ height: height + 24 }}>
      {data.map((d, i) => (
        <div key={`${d.label}-${i}`} className="group relative flex h-full flex-1 flex-col items-center justify-end">
          <div className="pointer-events-none absolute -top-1 z-10 hidden whitespace-nowrap rounded bg-ink px-1.5 py-0.5 text-[10px] font-medium text-white group-hover:block">
            {format(d.value)}
          </div>
          <div
            className="w-full max-w-8 rounded-t bg-primary/75 transition-colors group-hover:bg-primary"
            style={{ height: `${(d.value / max) * 100}%` }}
          />
          {i % labelEvery === 0 ? (
            <span className="mt-1 text-[10px] leading-none text-ink-faint">{d.label}</span>
          ) : (
            <span className="mt-1 h-3" />
          )}
        </div>
      ))}
    </div>
  );
}

function Donut({ data }: { data: { label: string; value: number }[] }) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) {
    return <p className="py-8 text-center text-sm text-ink-faint">No revenue in this period.</p>;
  }
  let acc = 0;
  const stops = data
    .map((d, i) => {
      const from = (acc / total) * 360;
      acc += d.value;
      const to = (acc / total) * 360;
      return `${PALETTE[i % PALETTE.length]} ${from}deg ${to}deg`;
    })
    .join(", ");
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative h-36 w-36 shrink-0 rounded-full" style={{ background: `conic-gradient(${stops})` }}>
        <div className="absolute inset-5 flex flex-col items-center justify-center rounded-full bg-surface">
          <p className="text-[10px] uppercase tracking-wide text-ink-faint">Total</p>
          <p className="text-base font-semibold tabular-nums">{total.toLocaleString()}</p>
        </div>
      </div>
      <ul className="w-full space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="text-ink-muted">{d.label}</span>
            <span className="ml-auto font-medium tabular-nums text-ink">{d.value.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HBarList({
  rows,
  format,
  color = PALETTE[0],
}: {
  rows: { name: string; value: number; detail?: string }[];
  format: (value: number) => string;
  color?: string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-ink-faint">No data in this period.</p>;
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.name} className="flex items-center gap-3">
          <div className="w-44 shrink-0">
            <p className="truncate text-sm text-ink">{r.name}</p>
            {r.detail ? <p className="text-[11px] text-ink-faint">{r.detail}</p> : null}
          </div>
          <div className="h-2.5 flex-1 overflow-hidden rounded bg-surface-muted">
            <div className="h-full rounded" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
          <span className="w-24 shrink-0 text-right text-sm font-medium tabular-nums text-ink">
            {format(r.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ReportsPage() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("tab") as Tab) ?? "overview";
  const [range, setRange] = useState<string>("30d");
  const [branchId, setBranchId] = useState<string>("");
  const [exporting, setExporting] = useState(false);

  const branchesQuery = useBusinessDetails();
  const params: ReportParams = { range, branchId: branchId || undefined };

  if (!can("reports:view")) return null;
  const canExport = can("reports:export");

  const tabs: { key: Tab; label: string; icon: typeof BarChart3 }[] = [
    { key: "overview", label: "Overview", icon: BarChart3 },
    { key: "revenue", label: "Revenue", icon: Landmark },
    { key: "bookings", label: "Bookings", icon: CalendarDays },
    { key: "customers", label: "Customers", icon: Users },
    { key: "resources", label: "Resources", icon: Boxes },
    { key: "menu", label: "Menu", icon: Package },
  ];

  const handleExport = async (dataset: Tab) => {
    setExporting(true);
    try {
      await exportReport(dataset, params);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not export report");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Business insights built from live data. Pick a period to explore.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-md border border-border bg-surface p-1" role="group" aria-label="Report period">
            {RANGES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setRange(value)}
                className={cn(
                  "rounded px-3 py-1.5 text-sm font-medium transition-colors",
                  range === value ? "bg-primary text-white" : "text-ink-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Select value={branchId} onChange={(event) => setBranchId(event.target.value)} aria-label="Filter by branch">
            <option value="">All branches</option>
            {branchesQuery.data?.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </Select>
          {canExport ? (
            <Button onClick={() => handleExport(tab)} disabled={exporting}>
              <Download className="h-4 w-4" aria-hidden />
              {exporting ? "Exporting…" : "Export CSV"}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-md border border-border bg-surface p-1" role="tablist" aria-label="Report sections">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setSearchParams({ tab: key })}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              tab === key ? "bg-primary-soft text-primary" : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" ? <OverviewTab params={params} currency={currency} /> : null}
      {tab === "revenue" ? <RevenueTab params={params} currency={currency} /> : null}
      {tab === "bookings" ? <BookingsTab params={params} currency={currency} /> : null}
      {tab === "customers" ? <CustomersTab params={params} currency={currency} /> : null}
      {tab === "resources" ? <ResourcesTab params={params} currency={currency} /> : null}
      {tab === "menu" ? <MenuTab params={params} currency={currency} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- Overview

function OverviewTab({ params, currency }: { params: ReportParams; currency: string }) {
  const query = useReportOverview(params);
  if (query.isLoading) return <PageLoader />;
  const data = query.data;

  if (!data) return <Card className="p-6 text-center text-sm text-danger">Couldn't load the overview report.</Card>;

  const labelEvery = data.points.length > 20 ? Math.ceil(data.points.length / 6) : 1;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label="Collected" value={data.kpis.collected} currency={currency} hint="Successful payments in period" />
        <KpiCard label="Refunded" value={data.kpis.refunded} currency={currency} hint="Money returned to customers" />
        <KpiCard label="Outstanding" value={data.kpis.outstanding} currency={currency} hint="Unpaid on bookings & orders" />
        <KpiCard label="Deposits" value={data.kpis.deposits} currency={currency} hint="Collected booking deposits" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <CountCard label="Bookings created" value={data.kpis.bookings} />
        <CountCard label="Orders created" value={data.kpis.orders} />
        <CountCard label="Customers" value={data.kpis.customers} />
      </div>
      <Card className="p-4">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">Collected per {data.groupBy}</h2>
          <span className="text-xs text-ink-faint">{data.points.length} points · {data.range}</span>
        </div>
        <BarChart
          data={data.points.map((p) => ({ label: p.label, value: p.collected }))}
          format={(value) => formatMoney(value, currency)}
          labelEvery={labelEvery}
        />
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Revenue

function RevenueTab({ params, currency }: { params: ReportParams; currency: string }) {
  const query = useReportRevenue(params);
  if (query.isLoading) return <PageLoader />;
  const data = query.data;

  if (!data) return <Card className="p-6 text-center text-sm text-danger">Couldn't load the revenue report.</Card>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard label="Collected" value={data.collected} currency={currency} />
        <KpiCard label="Refunded" value={data.refunded} currency={currency} />
        <KpiCard label="Outstanding" value={data.outstanding} currency={currency} />
        <KpiCard label="Deposits" value={data.deposits} currency={currency} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-4 text-sm font-semibold text-ink">By payment method</h2>
          <Donut data={data.byMethod.map((m) => ({ label: m.method.toLowerCase().replace(/_/g, " "), value: m.amount }))} />
        </Card>
        <Card className="p-4">
          <h2 className="mb-4 text-sm font-semibold text-ink">By source</h2>
          <HBarList
            rows={data.bySource.map((s) => ({ name: s.source === "BOOKING" ? "Bookings" : "Orders", value: s.amount, detail: `${s.count} payment${s.count === 1 ? "" : "s"}` }))}
            format={(value) => formatMoney(value, currency)}
          />
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Bookings

function BookingsTab({ params, currency }: { params: ReportParams; currency: string }) {
  const query = useReportBookings(params);
  if (query.isLoading) return <PageLoader />;
  const data = query.data;

  if (!data) return <Card className="p-6 text-center text-sm text-danger">Couldn't load the bookings report.</Card>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <CountCard label="Total bookings" value={data.total} />
        <CountCard label="Completed" value={data.completed} />
        <CountCard label="Cancelled" value={data.cancelled} />
        <CountCard label="Cancellation rate" value={Math.round(data.cancelledRate * 1000) / 10} hint="percent of total" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-4 text-sm font-semibold text-ink">By type</h2>
          <HBarList
            rows={data.byType.map((t) => ({ name: t.type.toLowerCase(), value: t.amount, detail: `${t.count} booking${t.count === 1 ? "" : "s"}` }))}
            format={(value) => formatMoney(value, currency)}
            color={PALETTE[1]}
          />
        </Card>
        <Card className="p-4">
          <h2 className="mb-4 text-sm font-semibold text-ink">By status</h2>
          <div className="space-y-2">
            {data.byStatus.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-faint">No data in this period.</p>
            ) : (
              data.byStatus.map((s) => (
                <div key={s.status} className="flex items-center gap-3">
                  <Badge tone={statusTone[s.status] ?? "neutral"}>{s.status.toLowerCase().replace(/_/g, " ")}</Badge>
                  <div className="h-2 flex-1 overflow-hidden rounded bg-surface-muted">
                    <div
                      className="h-full rounded bg-primary/75"
                      style={{ width: `${(s.count / data.total) * 100}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-sm font-medium tabular-nums text-ink">{s.count}</span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Customers

function CustomersTab({ params, currency }: { params: ReportParams; currency: string }) {
  const query = useReportCustomers(params);
  if (query.isLoading) return <PageLoader />;
  const data = query.data;

  if (!data) return <Card className="p-6 text-center text-sm text-danger">Couldn't load the customers report.</Card>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <CountCard label="Total customers" value={data.total} />
        <CountCard label="New in period" value={data.newInRange} />
      </div>
      <Card className="p-4">
        <div className="mb-3 flex items-center gap-2">
          <UserRound className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="text-sm font-semibold text-ink">Top customers by spend</h2>
        </div>
        {data.topCustomers.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-faint">No paying customers in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-ink-faint">
                  <th className="py-2 pr-3 font-medium">Customer</th>
                  <th className="py-2 pr-3 font-medium">Phone</th>
                  <th className="py-2 pr-3 text-right font-medium">Bookings</th>
                  <th className="py-2 pr-3 text-right font-medium">Orders</th>
                  <th className="py-2 text-right font-medium">Spent</th>
                </tr>
              </thead>
              <tbody>
                {data.topCustomers.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <td className="py-2.5 pr-3 font-medium text-ink">{c.name}</td>
                    <td className="py-2.5 pr-3 text-ink-muted">{c.phone ?? "—"}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{c.bookings}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{c.orders}</td>
                    <td className="py-2.5 text-right font-medium tabular-nums">{formatMoney(c.spent, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Resources

function ResourcesTab({ params, currency }: { params: ReportParams; currency: string }) {
  const query = useReportResources(params);
  if (query.isLoading) return <PageLoader />;
  const data = query.data;

  if (!data) return <Card className="p-6 text-center text-sm text-danger">Couldn't load the resources report.</Card>;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-sm font-semibold text-ink">Resource utilization</h2>
          </div>
          <span className="text-xs text-ink-faint">
            Window: {Math.round(data.rangeHours)} hours per resource · 24/7 availability
          </span>
        </div>
        {data.resources.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-faint">No active resources.</p>
        ) : (
          <div className="space-y-3">
            {data.resources.map((r) => (
              <div key={r.id}>
                <div className="flex items-center justify-between text-sm">
                  <p className="font-medium text-ink">
                    {r.name}
                    <span className="ml-2 text-xs font-normal text-ink-muted">
                      {r.type.toLowerCase()} · {r.branch}
                    </span>
                  </p>
                  <p className="text-xs tabular-nums text-ink-muted">
                    {Math.round(r.utilization * 1000) / 10}% · {formatMoney(r.revenue, currency)} revenue
                  </p>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded bg-surface-muted">
                  <div
                    className="h-full rounded"
                    style={{ width: `${Math.min(100, r.utilization * 100)}%`, background: PALETTE[0] }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Menu

function MenuTab({ params, currency }: { params: ReportParams; currency: string }) {
  const query = useReportMenu(params);
  if (query.isLoading) return <PageLoader />;
  const data = query.data;

  if (!data) return <Card className="p-6 text-center text-sm text-danger">Couldn't load the menu report.</Card>;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <div className="mb-4 flex items-center gap-2">
            <ReceiptText className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-sm font-semibold text-ink">Top items</h2>
          </div>
          <HBarList
            rows={data.topItems.map((i) => ({ name: i.name, value: i.revenue, detail: `${i.quantity} sold` }))}
            format={(value) => formatMoney(value, currency)}
          />
        </Card>
        <Card className="p-4">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-sm font-semibold text-ink">Top services</h2>
          </div>
          <HBarList
            rows={data.topServices.map((i) => ({ name: i.name, value: i.revenue, detail: `${i.quantity} booked` }))}
            format={(value) => formatMoney(value, currency)}
            color={PALETTE[1]}
          />
        </Card>
        <Card className="p-4">
          <div className="mb-4 flex items-center gap-2">
            <Package className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-sm font-semibold text-ink">Top packages</h2>
          </div>
          <HBarList
            rows={data.topPackages.map((i) => ({ name: i.name, value: i.revenue, detail: `${i.quantity} booked` }))}
            format={(value) => formatMoney(value, currency)}
            color={PALETTE[2]}
          />
        </Card>
      </div>
    </div>
  );
}
