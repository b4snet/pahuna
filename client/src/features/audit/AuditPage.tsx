import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Search } from "lucide-react";
import type { AuditLogEntry } from "@pahuna/shared";
import { api } from "../../lib/api";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { PageLoader } from "../../components/ui/Spinner";
import { Badge } from "../../components/ui/Badge";

interface AuditListResponse {
  data: { total: number; entries: AuditLogEntry[] };
}

interface Filters {
  action: string;
  entityType: string;
  search: string;
}

export function AuditPage() {
  const [filters, setFilters] = useState<Filters>({ action: "", entityType: "", search: "" });
  const [limit, setLimit] = useState(100);

  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.entityType) params.set("entityType", filters.entityType);
  if (filters.search) params.set("search", filters.search);
  params.set("limit", String(limit));

  const auditQuery = useQuery({
    queryKey: ["audit", filters, limit],
    queryFn: () =>
      api<AuditListResponse>(`/audit?${params.toString()}`).then((r) => r.data),
  });

  const entityOptions = [
    "business",
    "user",
    "staff",
    "role",
    "customer",
    "resource",
    "category",
    "package",
    "service",
    "booking",
    "menu_category",
    "menu_item",
    "order",
    "room_type",
    "event_type",
    "event",
    "payment",
    "invoice",
    "portal_link",
    "session",
  ];

  if (auditQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
        <p className="mt-1 text-sm text-ink-muted">
          A chronological record of important actions in this business.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">Search</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden />
              <Input
                value={filters.search}
                onChange={(event) => setFilters((value) => ({ ...value, search: event.target.value }))}
                placeholder="Action, entity, user…"
                className="pl-9"
              />
            </div>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">Action</span>
            <Input
              value={filters.action}
              onChange={(event) => setFilters((value) => ({ ...value, action: event.target.value }))}
              placeholder="e.g. booking.created"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">Entity type</span>
            <Select
              value={filters.entityType}
              onChange={(event) => setFilters((value) => ({ ...value, entityType: event.target.value }))}
            >
              <option value="">All types</option>
              {entityOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          </label>
        </div>
      </Card>

      {auditQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          Couldn't load the audit log.{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => auditQuery.refetch()}
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </Card>
      ) : (
        <Card className="divide-y divide-border">
          {auditQuery.data?.entries.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-faint">No audit entries match.</p>
          ) : null}
          {auditQuery.data?.entries.map((entry) => (
            <div key={entry.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-ink">
                  {entry.action}
                </code>
                <Badge tone="neutral">{entry.entityType}</Badge>
                <span className="font-mono text-xs text-ink-faint">#{entry.entityId.slice(-8)}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                <span>{entry.user ? entry.user.name : "System"}</span>
                <span>{new Date(entry.createdAt).toLocaleString()}</span>
                {entry.ip ? <span>· {entry.ip}</span> : null}
              </div>
            </div>
          ))}
        </Card>
      )}

      <div className="flex items-center justify-between">
        <p className="text-xs text-ink-faint">
          {auditQuery.data ? `${auditQuery.data.total.toLocaleString()} total` : ""}
        </p>
        <Select value={String(limit)} onChange={(event) => setLimit(Number(event.target.value))} className="w-32">
          <option value="50">50 rows</option>
          <option value="100">100 rows</option>
          <option value="200">200 rows</option>
        </Select>
      </div>
    </div>
  );
}
