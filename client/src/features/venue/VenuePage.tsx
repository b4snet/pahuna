import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router";
import {
  CalendarDays,
  DoorOpen,
  PartyPopper,
  Plus,
  Search,
  Tag,
  Trash2,
  Users,
} from "lucide-react";
import type { BusinessDetails, Customer, EventType, VenueEvent } from "@pahuna/shared";
import { EVENT_STATUSES } from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { formatMoney } from "../../lib/utils";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { PageLoader } from "../../components/ui/Spinner";
import { Select } from "../../components/ui/Select";
import { Textarea } from "../../components/ui/Textarea";
import { useAuthStore } from "../../lib/auth-store";
import { cn } from "../../lib/utils";
import {
  useCreateEvent,
  useCreateEventType,
  useDeleteEvent,
  useDeleteEventType,
  useEventStatus,
  useEventTypes,
  useEvents,
  useHalls,
  useUpdateEventType,
} from "./useVenue";

type Tab = "events" | "halls" | "types";

const statusTone: Record<string, BadgeTone> = {
  PENDING: "warning",
  CONFIRMED: "info",
  CHECKED_IN: "success",
  COMPLETED: "neutral",
  CANCELLED: "danger",
  NO_SHOW: "neutral",
};

const hallTone: Record<string, BadgeTone> = {
  AVAILABLE: "success",
  RESERVED: "info",
  OCCUPIED: "warning",
  CLEANING: "warning",
  MAINTENANCE: "danger",
  OUT_OF_SERVICE: "danger",
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toDateTimeLocal(date: Date): string {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
      {message}
    </div>
  );
}

function conflictMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Could not save event";
  if (error.code === "RESOURCE_CONFLICT") {
    return "Hall conflict — that hall/space is already booked for the selected dates.";
  }
  return error.message;
}

interface BusinessResponse {
  data: BusinessDetails;
}
interface CustomersResponse {
  data: Customer[];
}

export function VenuePage() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("tab") as Tab) ?? "events";

  const canView = can("venue:view");
  const canManageTypes = can("venue:manage");
  const canCreateEvent = can("bookings:create");
  const canConfirm = can("bookings:confirm");
  const canCheckin = can("bookings:update");
  const canComplete = can("bookings:complete");
  const canCancelEvent = can("bookings:cancel");
  const canDeleteEvent = can("bookings:delete");

  if (!canView) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Venue</h1>
          <p className="mt-1 text-sm text-ink-muted">Events, halls and event types.</p>
        </div>
      </div>

      <div className="flex gap-1 rounded-md border border-border bg-surface p-1" role="tablist" aria-label="Venue sections">
        {(
          [
            ["events", "Events", PartyPopper],
            ["halls", "Halls", DoorOpen],
            ["types", "Event types", Tag],
          ] as [Tab, string, typeof PartyPopper][]
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setSearchParams({ tab: key })}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              tab === key ? "bg-primary-soft text-primary" : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      {tab === "events" ? (
        <EventsTab
          currency={currency}
          canCreateEvent={canCreateEvent}
          canConfirm={canConfirm}
          canCheckin={canCheckin}
          canComplete={canComplete}
          canCancelEvent={canCancelEvent}
          canDeleteEvent={canDeleteEvent}
        />
      ) : null}
      {tab === "halls" ? <HallsTab currency={currency} /> : null}
      {tab === "types" ? <TypesTab currency={currency} canManageTypes={canManageTypes} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- Events

interface EventsTabProps {
  currency: string;
  canCreateEvent: boolean;
  canConfirm: boolean;
  canCheckin: boolean;
  canComplete: boolean;
  canCancelEvent: boolean;
  canDeleteEvent: boolean;
}

function EventsTab({
  currency,
  canCreateEvent,
  canConfirm,
  canCheckin,
  canComplete,
  canCancelEvent,
  canDeleteEvent,
}: EventsTabProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<VenueEvent | null>(null);
  const [viewingError, setViewingError] = useState<string | null>(null);

  const eventsQuery = useEvents({ search, status: statusFilter || undefined, eventTypeId: typeFilter || undefined });
  const hallsQuery = useHalls();
  const eventTypesQuery = useEventTypes();
  const businessQuery = useQuery({
    queryKey: ["business"],
    queryFn: () => api<BusinessResponse>("/business").then((r) => r.data),
  });
  const customersQuery = useQuery({
    queryKey: ["customers"],
    queryFn: () => api<CustomersResponse>("/customers").then((r) => r.data),
  });

  const createEvent = useCreateEvent();
  const eventStatus = useEventStatus();
  const deleteEvent = useDeleteEvent();

  const form = useForm<{
    customerId: string;
    branchId: string;
    eventTypeId: string;
    hallIds: string[];
    startAt: string;
    endAt: string;
    guests: string;
    depositAmount: string;
    note: string;
  }>({
    defaultValues: {
      customerId: "",
      branchId: "",
      eventTypeId: "",
      hallIds: [],
      startAt: "",
      endAt: "",
      guests: "",
      depositAmount: "",
      note: "",
    },
  });

  const openCreate = () => {
    const now = new Date();
    form.reset({
      customerId: "",
      branchId: businessQuery.data?.branches[0]?.id ?? "",
      eventTypeId: "",
      hallIds: [],
      startAt: toDateTimeLocal(now),
      endAt: toDateTimeLocal(new Date(now.getTime() + 4 * 60 * 60 * 1000)),
      guests: "",
      depositAmount: "",
      note: "",
    });
    setFormError(null);
    setFormOpen(true);
  };

  const submit = (values: {
    customerId: string;
    branchId: string;
    eventTypeId: string;
    hallIds: string[];
    startAt: string;
    endAt: string;
    guests: string;
    depositAmount: string;
    note: string;
  }) => {
    setFormError(null);
    if (values.hallIds.length === 0) {
      setFormError("Select at least one hall or space");
      return;
    }
    if (!values.branchId) {
      setFormError("Select a branch");
      return;
    }
    if (!values.startAt || !values.endAt) {
      setFormError("Event start and end times are required");
      return;
    }
    if (new Date(values.endAt) <= new Date(values.startAt)) {
      setFormError("Event end must be after its start");
      return;
    }

    createEvent.mutate(
      {
        customerId: values.customerId || null,
        branchId: values.branchId,
        eventTypeId: values.eventTypeId || null,
        hallIds: values.hallIds,
        startAt: new Date(values.startAt),
        endAt: new Date(values.endAt),
        guests: values.guests ? Number(values.guests) : null,
        depositAmount: values.depositAmount ? Number(values.depositAmount) : null,
        note: values.note || null,
        services: [],
        packages: [],
      },
      {
        onSuccess: () => setFormOpen(false),
        onError: (error) => setFormError(conflictMessage(error)),
      },
    );
  };

  const runStatus = (event: VenueEvent, status: (typeof EVENT_STATUSES)[number], reason?: string) => {
    eventStatus.mutate(
      { id: event.id, input: { status, reason: reason ?? null } },
      {
        onSuccess: () => setViewing(null),
        onError: (error) =>
          setViewingError(error instanceof ApiError ? error.message : "Could not update status"),
      },
    );
  };

  const actionsFor = (event: VenueEvent) => {
    const actions: { label: string; tone: "primary" | "secondary" | "danger"; onClick: () => void }[] = [];
    if (event.status === "PENDING" && canConfirm) {
      actions.push({ label: "Confirm", tone: "primary", onClick: () => runStatus(event, "CONFIRMED") });
    }
    if ((event.status === "PENDING" || event.status === "CONFIRMED") && canCheckin) {
      actions.push({ label: "Check in", tone: "primary", onClick: () => runStatus(event, "CHECKED_IN") });
    }
    if ((event.status === "CONFIRMED" || event.status === "CHECKED_IN") && canComplete) {
      actions.push({ label: "Complete", tone: "secondary", onClick: () => runStatus(event, "COMPLETED") });
    }
    if ((event.status === "PENDING" || event.status === "CONFIRMED") && canCancelEvent) {
      actions.push({ label: "No-show", tone: "secondary", onClick: () => runStatus(event, "NO_SHOW") });
    }
    if (event.status !== "COMPLETED" && event.status !== "CANCELLED" && canCancelEvent) {
      actions.push({ label: "Cancel", tone: "danger", onClick: () => runStatus(event, "CANCELLED") });
    }
    return actions;
  };

  if (eventsQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by number, guest or type…"
            className="pl-9"
            aria-label="Search events"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter events by status"
          >
            <option value="">All statuses</option>
            {EVENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.toLowerCase().replace(/_/g, " ")}
              </option>
            ))}
          </Select>
          <Select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            aria-label="Filter events by type"
          >
            <option value="">All types</option>
            {eventTypesQuery.data?.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </Select>
          {canCreateEvent ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden />
              New event
            </Button>
          ) : null}
        </div>
      </div>

      {eventsQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load events.</Card>
      ) : eventsQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No events yet.</Card>
      ) : (
        <div className="space-y-3">
          {eventsQuery.data?.map((event) => (
            <Card key={event.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums text-ink">{event.bookingNumber}</span>
                  {event.eventType ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-0.5 text-xs text-ink-muted">
                      {event.eventType.name}
                    </span>
                  ) : null}
                  <Badge tone={statusTone[event.status] ?? "neutral"}>
                    {event.status.toLowerCase().replace(/_/g, " ")}
                  </Badge>
                </div>
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatMoney(event.totalAmount, currency)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewing(event);
                  setViewingError(null);
                }}
                className="mt-2 block w-full text-left"
              >
                <p className="text-base font-medium text-ink">
                  {event.customer?.name ?? "Walk-in"}
                  {event.guests ? (
                    <span className="ml-2 text-sm font-normal text-ink-muted">· {event.guests} guests</span>
                  ) : null}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <DoorOpen className="h-3.5 w-3.5" aria-hidden />
                    {event.halls.map((hall) => hall.name).join(", ") || "—"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                    {formatDate(event.startAt)} → {formatDate(event.endAt)}
                  </span>
                </p>
              </button>
              {actionsFor(event).length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                  {actionsFor(event).map((action) => (
                    <Button
                      key={action.label}
                      variant={action.tone}
                      size="sm"
                      onClick={action.onClick}
                      disabled={eventStatus.isPending}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {/* New event */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="New event">
        <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer" htmlFor="event-customer">
              <Select id="event-customer" {...form.register("customerId")}>
                <option value="">Walk-in / no customer</option>
                {customersQuery.data?.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.phone ? ` · ${customer.phone}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Branch" htmlFor="event-branch" required>
              <Select id="event-branch" {...form.register("branchId")}>
                {businessQuery.data?.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Event type" htmlFor="event-type">
            <Select id="event-type" {...form.register("eventTypeId")}>
              <option value="">No type</option>
              {eventTypesQuery.data?.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset>
            <legend className="text-sm font-medium text-ink">Halls / spaces *</legend>
            <div className="mt-2 space-y-2">
              {hallsQuery.data?.map((hall) => (
                <label
                  key={hall.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
                >
                  <span className="flex items-center gap-2 text-sm">
                    <input type="checkbox" value={hall.id} {...form.register("hallIds")} className="h-4 w-4" />
                    {hall.name}
                    <span className="text-xs text-ink-faint">· {hall.branch.name}</span>
                  </span>
                  <span className="text-xs tabular-nums text-ink-muted">
                    {hall.baseRate != null ? formatMoney(hall.baseRate, currency) : "—"}
                  </span>
                </label>
              ))}
              {hallsQuery.isLoading ? <p className="text-xs text-ink-faint">Loading halls…</p> : null}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts" htmlFor="event-start" required>
              <Input id="event-start" type="datetime-local" {...form.register("startAt")} />
            </Field>
            <Field label="Ends" htmlFor="event-end" required>
              <Input id="event-end" type="datetime-local" {...form.register("endAt")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Guests" htmlFor="event-guests">
              <Input id="event-guests" type="number" min={1} placeholder="e.g. 200" {...form.register("guests")} />
            </Field>
            <Field label="Deposit" htmlFor="event-deposit" hint="Priced at hall rate">
              <Input id="event-deposit" type="number" min={0} placeholder="0" {...form.register("depositAmount")} />
            </Field>
          </div>
          <Field label="Note" htmlFor="event-note">
            <Textarea id="event-note" rows={2} placeholder="Decor, timing, special requests…" {...form.register("note")} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createEvent.isPending}>
              {createEvent.isPending ? "Creating…" : "Create event"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Event detail */}
      <Modal open={viewing !== null} onClose={() => setViewing(null)} title={viewing?.bookingNumber ?? ""}>
        {viewing ? (
          <div className="space-y-4">
            <ErrorBanner message={viewingError} />
            <div className="flex flex-wrap items-center gap-2">
              {viewing.eventType ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-0.5 text-xs text-ink-muted">
                  {viewing.eventType.name}
                </span>
              ) : null}
              <Badge tone={statusTone[viewing.status] ?? "neutral"}>
                {viewing.status.toLowerCase().replace(/_/g, " ")}
              </Badge>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Customer</dt>
                <dd className="text-right font-medium">{viewing.customer?.name ?? "Walk-in"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Halls / spaces</dt>
                <dd className="text-right">{viewing.halls.map((hall) => hall.name).join(", ") || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Starts</dt>
                <dd className="text-right">{formatDate(viewing.startAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Ends</dt>
                <dd className="text-right">{formatDate(viewing.endAt)}</dd>
              </div>
              {viewing.guests ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">Guests</dt>
                  <dd className="text-right">{viewing.guests}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Total</dt>
                <dd className="text-right font-semibold tabular-nums">{formatMoney(viewing.totalAmount, currency)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Deposit</dt>
                <dd className="text-right tabular-nums">{formatMoney(viewing.depositAmount, currency)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Remaining</dt>
                <dd className="text-right tabular-nums">{formatMoney(viewing.remainingAmount, currency)}</dd>
              </div>
              {viewing.cancellationReason ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">Cancellation reason</dt>
                  <dd className="text-right">{viewing.cancellationReason}</dd>
                </div>
              ) : null}
            </dl>
            {viewing.note ? (
              <div className="rounded-md bg-surface-muted px-3 py-2 text-sm text-ink-muted">{viewing.note}</div>
            ) : null}
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {actionsFor(viewing).map((action) => (
                <Button
                  key={action.label}
                  variant={action.tone}
                  size="sm"
                  onClick={action.onClick}
                  disabled={eventStatus.isPending}
                >
                  {action.label}
                </Button>
              ))}
            </div>
            {canDeleteEvent && viewing.status !== "CHECKED_IN" && viewing.status !== "COMPLETED" ? (
              <div className="border-t border-border pt-3">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    if (window.confirm(`Delete event ${viewing.bookingNumber}?`)) {
                      deleteEvent.mutate(viewing.id);
                      setViewing(null);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete event
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- Halls

function HallsTab({ currency }: { currency: string }) {
  const hallsQuery = useHalls();

  if (hallsQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      {hallsQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load halls.</Card>
      ) : hallsQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">
          No halls or spaces yet — add HALL / SPACE resources in Resources.
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {hallsQuery.data?.map((hall) => (
            <Card key={hall.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <DoorOpen className="h-4 w-4 text-primary" aria-hidden />
                  <p className="text-sm font-semibold">{hall.name}</p>
                </div>
                <Badge tone={hallTone[hall.status] ?? "neutral"}>
                  {hall.status.toLowerCase().replace(/_/g, " ")}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                {hall.type.toLowerCase()} · {hall.branch.name}
              </p>
              {hall.amenities.length > 0 ? (
                <p className="mt-1 text-xs text-ink-faint">{hall.amenities.join(", ")}</p>
              ) : null}
              <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
                <span>{hall.capacity != null ? `${hall.capacity} guests` : "—"}</span>
                <span className="tabular-nums">
                  {hall.baseRate != null ? formatMoney(hall.baseRate, currency) : "—"}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Event types

function TypesTab({ currency, canManageTypes }: { currency: string; canManageTypes: boolean }) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingType, setEditingType] = useState<EventType | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const eventTypesQuery = useEventTypes();
  const createEventType = useCreateEventType();
  const updateEventType = useUpdateEventType();
  const deleteEventType = useDeleteEventType();

  const form = useForm<{
    name: string;
    description: string;
    capacity: string;
    basePrice: string;
    color: string;
    active: boolean;
  }>({
    defaultValues: {
      name: "",
      description: "",
      capacity: "",
      basePrice: "",
      color: "",
      active: true,
    },
  });

  const openCreate = () => {
    form.reset({ name: "", description: "", capacity: "", basePrice: "", color: "", active: true });
    setEditingType(null);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (type: EventType) => {
    form.reset({
      name: type.name,
      description: type.description ?? "",
      capacity: type.capacity != null ? String(type.capacity) : "",
      basePrice: type.basePrice != null ? String(type.basePrice) : "",
      color: type.color ?? "",
      active: type.active,
    });
    setEditingType(type);
    setFormError(null);
    setFormOpen(true);
  };

  const submit = (values: {
    name: string;
    description: string;
    capacity: string;
    basePrice: string;
    color: string;
    active: boolean;
  }) => {
    setFormError(null);
    if (!values.name.trim()) {
      setFormError("Name is required");
      return;
    }
    const base = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      capacity: values.capacity ? Number(values.capacity) : null,
      basePrice: values.basePrice ? Number(values.basePrice) : null,
      color: values.color.trim() || undefined,
      active: values.active,
    };
    if (editingType) {
      updateEventType.mutate(
        { id: editingType.id, input: base },
        {
          onSuccess: () => setFormOpen(false),
          onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not save event type"),
        },
      );
    } else {
      createEventType.mutate(base, {
        onSuccess: () => setFormOpen(false),
        onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not save event type"),
      });
    }
  };

  if (eventTypesQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          Event types label bookings — weddings, birthdays, corporate events and more.
        </p>
        {canManageTypes ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            New event type
          </Button>
        ) : null}
      </div>

      {eventTypesQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load event types.</Card>
      ) : eventTypesQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No event types yet.</Card>
      ) : (
        <div className="space-y-3">
          {eventTypesQuery.data?.map((type) => (
            <Card key={type.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {type.color ? (
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: type.color }}
                      aria-hidden
                    />
                  ) : null}
                  <div>
                    <p className="text-sm font-semibold">{type.name}</p>
                    {type.description ? (
                      <p className="mt-0.5 text-xs text-ink-muted">{type.description}</p>
                    ) : null}
                  </div>
                </div>
                {canManageTypes ? (
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => openEdit(type)}>
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        if (window.confirm(`Delete event type ${type.name}?`)) {
                          deleteEventType.mutate(type.id);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                ) : null}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" aria-hidden />
                  {type.capacity != null ? `${type.capacity} guests` : "—"}
                </span>
                <span className="tabular-nums">
                  {type.basePrice != null ? formatMoney(type.basePrice, currency) : "—"}
                </span>
                <span>{type.active ? "Active" : "Inactive"}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editingType ? "Edit event type" : "New event type"}>
        <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Name" htmlFor="type-name" required>
            <Input id="type-name" placeholder="e.g. Wedding" {...form.register("name")} />
          </Field>
          <Field label="Description" htmlFor="type-description">
            <Textarea id="type-description" rows={2} {...form.register("description")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Capacity" htmlFor="type-capacity">
              <Input id="type-capacity" type="number" min={1} {...form.register("capacity")} />
            </Field>
            <Field label="Base price" htmlFor="type-basePrice">
              <Input id="type-basePrice" type="number" min={0} {...form.register("basePrice")} />
            </Field>
          </div>
          <Field label="Color" htmlFor="type-color" hint="Optional — shown as a dot">
            <Input id="type-color" type="color" className="h-10 w-20 px-1" {...form.register("color")} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...form.register("active")} className="h-4 w-4" />
            Active
          </label>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createEventType.isPending || updateEventType.isPending}>
              {editingType ? "Save changes" : "Create event type"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
