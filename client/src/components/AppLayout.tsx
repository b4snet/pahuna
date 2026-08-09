import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import {
  BarChart3,
  Bell,
  BedDouble,
  Building2,
  CalendarCheck2,
  CalendarDays,
  LayoutDashboard,
  Landmark,
  LogOut,
  Menu,
  MoreHorizontal,
  NotebookText,
  Package,
  PartyPopper,
  Settings,
  Share2,
  ShieldCheck,
  ScrollText,
  UserRound,
  UserRoundCog,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import type { PermissionKey } from "@pahuna/shared";
import { NotificationsBell } from "../features/notifications/NotificationsBell";
import { api } from "../lib/api";
import { useAuthStore } from "../lib/auth-store";
import { can, onboardingComplete } from "../lib/permissions";
import { cn } from "../lib/utils";
import { Badge, type BadgeTone } from "./ui/Badge";
import { Button } from "./ui/Button";

function roleTone(role: string): BadgeTone {
  switch (role) {
    case "Owner":
      return "info";
    case "Admin":
      return "warning";
    case "Manager":
      return "success";
    default:
      return "neutral";
  }
}

function SessionRefresher() {
  const setSession = useAuthStore((s) => s.setSession);
  useEffect(() => {
    let cancelled = false;
    api<{ data: import("@pahuna/shared").AuthSessionUser }>("/auth/me")
      .then(({ data }) => {
        if (!cancelled) setSession(data);
      })
      .catch(() => {
        // 401 handled by the api client (refresh + redirect).
      });
    return () => {
      cancelled = true;
    };
  }, [setSession]);
  return null;
}

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission: PermissionKey | null;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, permission: null },
  { to: "/customers", label: "Customers", icon: UserRound, permission: "customers:view" },
  { to: "/resources", label: "Resources", icon: Building2, permission: "resources:view" },
  { to: "/bookings", label: "Bookings", icon: CalendarCheck2, permission: "bookings:view" },
  { to: "/calendar", label: "Calendar", icon: CalendarDays, permission: "calendar:view" },
  { to: "/channels", label: "Channels", icon: Share2, permission: "portal:manage" },
  { to: "/orders", label: "Orders", icon: NotebookText, permission: "orders:view" },
  { to: "/menu", label: "Menu", icon: UtensilsCrossed, permission: "menu:view" },
  { to: "/hotel", label: "Hotel", icon: BedDouble, permission: "hotel:view" },
  { to: "/venue", label: "Venue", icon: PartyPopper, permission: "venue:view" },
  { to: "/finance", label: "Finance", icon: Landmark, permission: "payments:view" },
  { to: "/reports", label: "Reports", icon: BarChart3, permission: "reports:view" },
  { to: "/staff", label: "Staff", icon: Users, permission: "staff:view" },
  { to: "/roles", label: "Roles", icon: UserRoundCog, permission: "roles:view" },
  { to: "/catalog", label: "Catalog", icon: Package, permission: "catalog:view" },
  { to: "/notifications", label: "Notifications", icon: Bell, permission: "notifications:view" },
  { to: "/settings", label: "Settings", icon: Settings, permission: "settings:view" },
  { to: "/audit", label: "Audit log", icon: ScrollText, permission: "audit:view" },
];

/** Items shown directly in the mobile bottom bar (max 5); the rest live in the More sheet. */
const MOBILE_TABS = new Set(["/", "/customers", "/bookings", "/orders", "/staff"]);

function visibleNav() {
  return NAV_ITEMS.filter((item) => item.permission === null || can(item.permission));
}

function mobileTabs(nav: NavItem[]) {
  return nav.filter((item) => MOBILE_TABS.has(item.to));
}

function moreItems(nav: NavItem[]) {
  return nav.filter((item) => !MOBILE_TABS.has(item.to));
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function AppLayout() {
  const navigate = useNavigate();
  const session = useAuthStore((s) => s.session);
  const clear = useAuthStore((s) => s.clear);
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const showOnboardingPrompt = session ? !onboardingComplete(session) : false;
  const nav = visibleNav();
  const primaryTabs = mobileTabs(nav);
  const more = moreItems(nav);

  const handleLogout = async () => {
    try {
      await api<{ ok: boolean }>("/auth/logout", { method: "POST" });
    } catch {
      // Revoke locally regardless of server outcome.
    }
    clear();
    navigate("/login", { replace: true });
  };

  return (
    <div className={cn("min-h-dvh bg-background text-ink", collapsed ? "lg:pl-16" : "lg:pl-60")}>
      <SessionRefresher />

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-surface lg:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-white">
            <Building2 className="h-4 w-4" aria-hidden />
          </span>
          {!collapsed ? (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold tracking-tight">PAHUNA</p>
              <p className="truncate text-[11px] text-ink-muted">{session?.business.name}</p>
            </div>
          ) : null}
        </div>

        <nav aria-label="Primary" className="flex-1 space-y-1 overflow-y-auto p-2">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                cn(
                  "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                  collapsed && "justify-center px-0",
                  isActive
                    ? "bg-primary-soft text-primary"
                    : "text-ink-muted hover:bg-surface-muted hover:text-ink",
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {!collapsed ? <span className="truncate">{label}</span> : null}
            </NavLink>
          ))}
        </nav>

        {session ? (
          <div className="border-t border-border p-2">
            <div className="flex items-center gap-2.5 rounded-md px-2 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
                {initials(session.user.name)}
              </span>
              {!collapsed ? (
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="truncate text-sm font-medium">{session.user.name}</p>
                  <p className="truncate text-[11px] text-ink-muted">{session.role.name}</p>
                </div>
              ) : null}
              <Button variant="ghost" size="sm" onClick={handleLogout} aria-label="Sign out">
                <LogOut className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink lg:flex"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>

          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-white lg:hidden">
            <Building2 className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0 leading-tight lg:hidden">
            <p className="truncate text-sm font-semibold tracking-tight">PAHUNA</p>
            <p className="truncate text-[11px] text-ink-muted">{session?.business.name}</p>
          </div>

          <div className="hidden min-w-0 flex-1 lg:block">
            <p className="truncate text-sm font-semibold tracking-tight">{session?.business.name}</p>
            <p className="truncate text-[11px] text-ink-muted">
              {session?.branch ? session.branch.name : "No branch assigned"}
            </p>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <NotificationsBell />
            <Badge tone={roleTone(session?.role.name ?? "")} className="hidden md:inline-flex">
              {session?.role.name}
            </Badge>
            <span className="hidden max-w-[140px] truncate text-sm font-medium lg:block">
              {session?.user.name}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout} aria-label="Sign out">
              <LogOut className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      {showOnboardingPrompt && session ? (
        <div className="border-b border-primary/20 bg-primary-soft">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-sm text-primary">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
              <span>
                <strong>Your workspace isn't set up yet.</strong> Add your details to start taking
                bookings.
              </span>
            </div>
            <Link
              to="/onboarding"
              className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-center text-sm font-medium text-white transition-colors hover:bg-primary-strong"
            >
              Complete setup
            </Link>
          </div>
        </div>
      ) : null}

      <main className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 lg:px-8 lg:pb-10">
        <Outlet />
      </main>

      <footer className="hidden border-t border-border lg:block">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-8 py-4 text-xs text-ink-faint">
          <span>PAHUNA · hospitality management</span>
          <span>{session?.business.slug}</span>
        </div>
      </footer>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="flex">
          {primaryTabs.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex min-w-0 flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors",
                  isActive ? "text-primary" : "text-ink-muted hover:text-ink",
                )
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
          {more.length > 0 ? (
            <button
              type="button"
              onClick={() => setMoreOpen((value) => !value)}
              aria-expanded={moreOpen}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors",
                moreOpen ? "text-primary" : "text-ink-muted hover:text-ink",
              )}
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden />
              <span>More</span>
            </button>
          ) : null}
        </div>
      </nav>

      {/* Mobile More sheet */}
      {moreOpen ? (
        <>
          <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setMoreOpen(false)} aria-hidden />
          <div
            role="dialog"
            aria-label="More options"
            className="fixed inset-x-0 bottom-0 z-50 overflow-hidden rounded-t-lg border border-border bg-surface shadow-xl lg:hidden"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold tracking-tight">More</h2>
              <Button variant="ghost" size="sm" onClick={() => setMoreOpen(false)} aria-label="Close">
                <Menu className="h-4 w-4" aria-hidden />
              </Button>
            </div>
            <nav aria-label="More" className="max-h-[60dvh] overflow-y-auto p-2">
              {more.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                      isActive ? "bg-primary-soft text-primary" : "text-ink-muted hover:bg-surface-muted hover:text-ink",
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            {session ? (
              <div className="border-t border-border p-2">
                <Button variant="ghost" className="w-full justify-start text-danger" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" aria-hidden />
                  Sign out
                </Button>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
