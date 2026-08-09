import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { BusinessDetails, CalendarEvent } from "@pahuna/shared";
import { api } from "../../lib/api";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { PageLoader } from "../../components/ui/Spinner";
import { useCalendar } from "./useCalendar";

interface BusinessResponse {
  data: BusinessDetails;
}

const statusTone: Record<string, BadgeTone> = {
  PENDING: "warning",
  CONFIRMED: "info",
  CHECKED_IN: "success",
  COMPLETED: "neutral",
};

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function CalendarPage() {
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState<string | null>(() => dateKey(new Date()));
  const [branchId, setBranchId] = useState("");

  const from = startOfMonth(cursor);
  const to = endOfMonth(cursor);

  const calendarQuery = useCalendar(from, to, branchId || undefined);
  const businessQuery = useQuery({
    queryKey: ["business"],
    queryFn: () => api<BusinessResponse>("/business").then((r) => r.data),
  });

  const cells = useMemo(() => {
    const first = startOfMonth(cursor);
    const last = endOfMonth(cursor);
    const leading = first.getDay();
    const dayCount = last.getDate();
    const rows: (Date | null)[] = [];
    for (let i = 0; i < leading; i++) rows.push(null);
    for (let day = 1; day <= dayCount; day++) rows.push(new Date(cursor.getFullYear(), cursor.getMonth(), day));
    return rows;
  }, [cursor]);

  const eventsByDay = useMemo(() => {
    const events = calendarQuery.data?.events ?? [];
    const map = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const start = new Date(event.startAt);
      const end = new Date(event.endAt);
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
      for (let d = day; d <= last; d.setDate(d.getDate() + 1)) {
        const key = dateKey(d);
        const list = map.get(key) ?? [];
        list.push(event);
        map.set(key, list);
      }
    }
    return map;
  }, [calendarQuery.data]);

  const selectedEvents = selected ? (eventsByDay.get(selected) ?? []) : [];

  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  if (calendarQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
          <p className="mt-1 text-sm text-ink-muted">See all bookings across resources and branches.</p>
        </div>
        {businessQuery.data?.branches.length ? (
          <select
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
            aria-label="Filter by branch"
          >
            <option value="">All branches</option>
            {businessQuery.data.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </Button>
          <p className="text-sm font-semibold tracking-tight">{monthLabel}</p>
          <Button variant="ghost" size="sm" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Next month">
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border border-border bg-border">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day} className="bg-surface px-1 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              {day}
            </div>
          ))}
          {cells.map((date, index) => {
            const key = date ? dateKey(date) : `blank-${index}`;
            const events = date ? (eventsByDay.get(key) ?? []) : [];
            const isSelected = date && selected === key;
            const isToday = date && dateKey(new Date()) === key;
            return (
              <div
                key={key}
                className={date ? "min-h-16 cursor-pointer bg-surface p-1 transition-colors hover:bg-surface-muted" : "bg-surface"}
                onClick={() => date && setSelected(key)}
                role={date ? "button" : undefined}
                aria-label={date ? `Bookings on ${key}` : undefined}
              >
                {date ? (
                  <>
                    <p
                      className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                        isToday ? "bg-primary text-white" : isSelected ? "bg-primary-soft text-primary" : "text-ink"
                      }`}
                    >
                      {date.getDate()}
                    </p>
                    {events.length > 0 ? (
                      <div className="mt-1 space-y-0.5">
                        <p className="text-center text-[10px] font-semibold tabular-nums text-primary">
                          {events.length} booking{events.length > 1 ? "s" : ""}
                        </p>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>

      <section aria-label={`Bookings on ${selected ?? ""}`}>
        <h2 className="mb-3 text-sm font-semibold tracking-tight text-ink">
          {selected
            ? new Date(`${selected}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
            : "Select a day"}
        </h2>
        {selectedEvents.length === 0 ? (
          <Card className="p-6 text-center text-sm text-ink-faint">No bookings on this day.</Card>
        ) : (
          <div className="space-y-2">
            {selectedEvents
              .slice()
              .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
              .map((event) => (
                <Card key={event.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <span className="text-sm font-semibold tabular-nums text-ink">{event.bookingNumber}</span>
                    <span className="text-sm font-medium text-ink">{event.customerName ?? "Walk-in"}</span>
                    <Badge tone={statusTone[event.status] ?? "neutral"}>{event.status.toLowerCase().replace(/_/g, " ")}</Badge>
                    <Badge tone="neutral">{event.type.toLowerCase()}</Badge>
                  </div>
                  <div className="text-right text-xs text-ink-muted">
                    <p className="tabular-nums">
                      {formatTime(event.startAt)} – {formatTime(event.endAt)}
                    </p>
                    {event.resources.length > 0 ? <p className="max-w-56 truncate">{event.resources.map((r) => r.name).join(", ")}</p> : null}
                    {event.guests ? <p>{event.guests} guests</p> : null}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => window.location.assign(`/bookings?q=${encodeURIComponent(event.bookingNumber)}`)}
                  >
                    View booking
                  </Button>
                </Card>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
