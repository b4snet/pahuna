import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  Landmark,
  NotebookText,
  PartyPopper,
  ShieldCheck,
  UserRoundCog,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import type { DashboardStats } from "@pahuna/shared";
import { api } from "../../lib/api";
import { useAuthStore } from "../../lib/auth-store";
import { can, onboardingComplete } from "../../lib/permissions";
import { formatMoney } from "../../lib/utils";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { useFinanceSummary } from "../finance/useFinance";

interface StatsResponse {
  data: DashboardStats;
}

function formatBusinessType(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function StatCard({
  label,
  value,
  icon: Icon,
  hint,
}: {
  label: string;
  value: number | string;
  icon: typeof Users;
  hint?: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" aria-hidden />
        <p className="text-sm font-medium text-ink-muted">{label}</p>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-faint">{hint}</p> : null}
    </Card>
  );
}

export function DashboardPage() {
  const session = useAuthStore((s) => s.session);

  const statsQuery = useQuery({
    queryKey: ["business", "stats"],
    queryFn: () => api<StatsResponse>("/business/stats").then((r) => r.data),
  });

  const financeSummaryQuery = useFinanceSummary();
  const showFinance = can("payments:view");
  const finance = financeSummaryQuery.data;
  const currency = session?.business.currency ?? "INR";

  if (!session) return null;

  const done = onboardingComplete(session);
  const stats = statsQuery.data;
  const quickLinks = [
    { to: "/orders", label: "New order", permission: "orders:create", icon: NotebookText },
    { to: "/hotel", label: "Manage hotel", permission: "hotel:view", icon: BedDouble },
    { to: "/venue", label: "Manage venue", permission: "venue:view", icon: PartyPopper },
    { to: "/finance", label: "Manage finance", permission: "payments:view", icon: Landmark },
    { to: "/reports", label: "Reports & analytics", permission: "reports:view", icon: BarChart3 },
    { to: "/menu", label: "Manage menu", permission: "menu:view", icon: UtensilsCrossed },
    { to: "/staff", label: "Manage staff", permission: "staff:view", icon: Users },
    { to: "/roles", label: "Roles & permissions", permission: "roles:view", icon: UserRoundCog },
    { to: "/notifications", label: "Notifications", permission: "notifications:view", icon: Bell },
    { to: "/settings", label: "Workspace settings", permission: "settings:view", icon: Building2 },
  ].filter((link) => can(link.permission as never));

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome back, {session.user.name.split(" ")[0]}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          {session.business.name} · {formatBusinessType(session.business.businessType)}
        </p>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Staff"
          value={stats?.staff ?? 0}
          icon={Users}
          hint={statsQuery.isLoading ? "Loading…" : "Active members"}
        />
        <StatCard label="Roles" value={stats?.roles ?? 0} icon={UserRoundCog} />
        <StatCard label="Resources" value={stats?.resources ?? 0} icon={Building2} />
        <StatCard label="Branches" value={stats?.branches ?? 0} icon={ShieldCheck} />
        <StatCard label="Customers" value={stats?.customers ?? 0} icon={Users} />
        <StatCard
          label="Bookings"
          value={stats?.bookings ?? 0}
          icon={CalendarDays}
          hint={
            stats && stats.todayBookings > 0 ? `${stats.todayBookings} today` : "No bookings yet"
          }
        />
        {session.permissions.includes("orders:view") ? (
          <StatCard
            label="Orders"
            value={stats?.orders ?? 0}
            icon={NotebookText}
            hint={stats && stats.openOrders > 0 ? `${stats.openOrders} open` : "No orders today"}
          />
        ) : null}
        {session.permissions.includes("hotel:view") ? (
          <StatCard
            label="Stays"
            value={stats?.stays ?? 0}
            icon={BedDouble}
            hint={
              stats && stats.openStays > 0
                ? `${stats.openStays} in-house`
                : stats && stats.pendingHousekeeping > 0
                  ? `${stats.pendingHousekeeping} rooms to clean`
                  : "No stays yet"
            }
          />
        ) : null}
        {session.permissions.includes("venue:view") ? (
          <StatCard
            label="Events"
            value={stats?.events ?? 0}
            icon={PartyPopper}
            hint={
              stats && stats.activeEvents > 0
                ? `${stats.activeEvents} in progress`
                : "No events yet"
            }
          />
        ) : null}
        {session.permissions.includes("notifications:view") ? (
          <StatCard label="Unread" value={stats?.unreadNotifications ?? 0} icon={Bell} />
        ) : null}
      </section>

      {showFinance ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">Finance</h2>
            <Link to="/finance" className="text-xs font-medium text-primary hover:text-primary-strong">
              Manage finance
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Collected"
              value={formatMoney(finance?.collected ?? 0, currency)}
              icon={Landmark}
              hint={financeSummaryQuery.isLoading ? "Loading…" : "All successful payments"}
            />
            <StatCard
              label="Today"
              value={formatMoney(finance?.todayCollected ?? 0, currency)}
              icon={CalendarDays}
            />
            <StatCard
              label="Outstanding"
              value={formatMoney(finance?.outstanding ?? 0, currency)}
              icon={Users}
            />
            <StatCard
              label="Deposits"
              value={formatMoney(finance?.deposits ?? 0, currency)}
              icon={ShieldCheck}
            />
          </div>
        </section>
      ) : null}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
          Quick actions
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {quickLinks.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to}>
              <Card className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-muted">
                <Icon className="h-5 w-5 text-primary" aria-hidden />
                <span className="text-sm font-medium">{label}</span>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {!done ? (
        <Card className="p-4">
          <div className="flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-warning" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Workspace setup not finished</p>
              <p className="text-xs text-ink-muted">
                Add your business details, branch and resources to go live.
              </p>
            </div>
            <Link
              to="/onboarding"
              className="inline-flex h-9 shrink-0 items-center rounded-md bg-primary px-3 text-sm font-medium text-white transition-colors hover:bg-primary-strong"
            >
              Finish setup
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
            <p className="text-sm font-medium">Workspace is set up</p>
          </div>
          <p className="mt-2 text-sm text-ink">
            {session.business.name} · {session.business.currency} · {session.business.timezone}
          </p>
          <div className="mt-3">
            <Badge tone={session.business.status === "ACTIVE" ? "success" : "neutral"}>
              {session.business.status.toLowerCase()}
            </Badge>
          </div>
        </Card>
      )}
    </div>
  );
}
