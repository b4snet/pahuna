import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router";
import {
  BedDouble,
  CalendarDays,
  ClipboardList,
  DoorOpen,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type {
  BusinessDetails,
  Customer,
  RoomType,
  Stay,
} from "@pahuna/shared";
import {
  HOUSEKEEPING_PRIORITIES,
  HOUSEKEEPING_STATUSES,
  HOUSEKEEPING_TYPES,
  STAY_STATUSES,
} from "@pahuna/shared";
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
  useCreateHousekeepingTask,
  useCreateRoomType,
  useCreateStay,
  useDeleteRoomType,
  useDeleteStay,
  useHousekeeping,
  useHousekeepingStatus,
  useRoomTypes,
  useRooms,
  useStayStatus,
  useStays,
  useUpdateRoomType,
} from "./useHotel";

type Tab = "stays" | "rooms" | "housekeeping";

const statusTone: Record<string, BadgeTone> = {
  PENDING: "warning",
  CONFIRMED: "info",
  CHECKED_IN: "success",
  COMPLETED: "neutral",
  CANCELLED: "danger",
  NO_SHOW: "neutral",
};

const roomTone: Record<string, BadgeTone> = {
  AVAILABLE: "success",
  RESERVED: "info",
  OCCUPIED: "warning",
  CLEANING: "warning",
  MAINTENANCE: "danger",
  OUT_OF_SERVICE: "danger",
};

const taskTone: Record<string, BadgeTone> = {
  PENDING: "warning",
  IN_PROGRESS: "info",
  COMPLETED: "success",
  CANCELLED: "neutral",
};

const priorityTone: Record<string, BadgeTone> = {
  LOW: "neutral",
  MEDIUM: "warning",
  HIGH: "danger",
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
  if (!(error instanceof ApiError)) return "Could not save stay";
  if (error.code === "RESOURCE_CONFLICT") {
    return "Room conflict — that room is already booked for the selected dates.";
  }
  return error.message;
}

interface BusinessResponse {
  data: BusinessDetails;
}
interface CustomersResponse {
  data: Customer[];
}

export function HotelPage() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("tab") as Tab) ?? "stays";

  const canView = can("hotel:view");
  const canManageRoomTypes = can("hotel:manage");
  const canCheckin = can("hotel:checkin");
  const canHousekeeping = can("hotel:housekeeping");
  const canCreateStay = can("bookings:create");
  const canConfirm = can("bookings:confirm");
  const canCancelStay = can("bookings:cancel");
  const canDeleteStay = can("bookings:delete");

  if (!canView) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hotel</h1>
          <p className="mt-1 text-sm text-ink-muted">Stays, rooms and housekeeping.</p>
        </div>
      </div>

      <div className="flex gap-1 rounded-md border border-border bg-surface p-1" role="tablist" aria-label="Hotel sections">
        {(
          [
            ["stays", "Stays", CalendarDays],
            ["rooms", "Rooms", DoorOpen],
            ["housekeeping", "Housekeeping", ClipboardList],
          ] as [Tab, string, typeof CalendarDays][]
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

      {tab === "stays" ? <StaysTab currency={currency} canCheckin={canCheckin} canCreateStay={canCreateStay} canConfirm={canConfirm} canCancelStay={canCancelStay} canDeleteStay={canDeleteStay} /> : null}
      {tab === "rooms" ? <RoomsTab currency={currency} canManageRoomTypes={canManageRoomTypes} /> : null}
      {tab === "housekeeping" ? <HousekeepingTab canHousekeeping={canHousekeeping} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- Stays

interface StaysTabProps {
  currency: string;
  canCheckin: boolean;
  canCreateStay: boolean;
  canConfirm: boolean;
  canCancelStay: boolean;
  canDeleteStay: boolean;
}

function StaysTab({ currency, canCheckin, canCreateStay, canConfirm, canCancelStay, canDeleteStay }: StaysTabProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Stay | null>(null);
  const [viewingError, setViewingError] = useState<string | null>(null);

  const staysQuery = useStays({ search, status: statusFilter || undefined });
  const roomsQuery = useRooms();
  const businessQuery = useQuery({
    queryKey: ["business"],
    queryFn: () => api<BusinessResponse>("/business").then((r) => r.data),
  });
  const customersQuery = useQuery({
    queryKey: ["customers"],
    queryFn: () => api<CustomersResponse>("/customers").then((r) => r.data),
  });

  const createStay = useCreateStay();
  const stayStatus = useStayStatus();
  const deleteStay = useDeleteStay();

  const form = useForm<{
    customerId: string;
    branchId: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    guests: string;
    depositAmount: string;
    note: string;
  }>({
    defaultValues: {
      customerId: "",
      branchId: "",
      roomId: "",
      checkIn: "",
      checkOut: "",
      guests: "",
      depositAmount: "",
      note: "",
    },
  });

  const openCreate = () => {
    const now = new Date();
    const checkIn = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const checkOut = new Date(now.getTime() + 26 * 60 * 60 * 1000);
    form.reset({
      customerId: "",
      branchId: businessQuery.data?.branches[0]?.id ?? "",
      roomId: "",
      checkIn: toDateTimeLocal(checkIn),
      checkOut: toDateTimeLocal(checkOut),
      guests: "2",
      depositAmount: "",
      note: "",
    });
    setFormError(null);
    setFormOpen(true);
  };

  const submit = (values: {
    customerId: string;
    branchId: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    guests: string;
    depositAmount: string;
    note: string;
  }) => {
    setFormError(null);
    if (!values.roomId) {
      setFormError("Select a room");
      return;
    }
    if (!values.branchId) {
      setFormError("Select a branch");
      return;
    }
    if (!values.checkIn || !values.checkOut) {
      setFormError("Check-in and check-out are required");
      return;
    }
    if (new Date(values.checkOut) <= new Date(values.checkIn)) {
      setFormError("Check-out must be after check-in");
      return;
    }

    createStay.mutate(
      {
        customerId: values.customerId || null,
        branchId: values.branchId,
        roomId: values.roomId,
        checkIn: new Date(values.checkIn),
        checkOut: new Date(values.checkOut),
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

  const runStatus = (stay: Stay, status: (typeof STAY_STATUSES)[number], reason?: string) => {
    stayStatus.mutate(
      { id: stay.id, input: { status, reason: reason ?? null } },
      {
        onSuccess: () => setViewing(null),
        onError: (error) =>
          setViewingError(error instanceof ApiError ? error.message : "Could not update status"),
      },
    );
  };

  const actionsFor = (stay: Stay) => {
    const actions: { label: string; tone: "primary" | "secondary" | "danger"; onClick: () => void }[] = [];
    if (stay.status === "PENDING" && canConfirm) {
      actions.push({ label: "Confirm", tone: "primary", onClick: () => runStatus(stay, "CONFIRMED") });
    }
    if ((stay.status === "PENDING" || stay.status === "CONFIRMED") && canCheckin) {
      actions.push({ label: "Check in", tone: "primary", onClick: () => runStatus(stay, "CHECKED_IN") });
    }
    if ((stay.status === "CONFIRMED" || stay.status === "CHECKED_IN") && canCheckin) {
      actions.push({ label: "Check out", tone: "secondary", onClick: () => runStatus(stay, "COMPLETED") });
    }
    if ((stay.status === "PENDING" || stay.status === "CONFIRMED") && canCancelStay) {
      actions.push({ label: "No-show", tone: "secondary", onClick: () => runStatus(stay, "NO_SHOW") });
    }
    if (stay.status !== "COMPLETED" && stay.status !== "CANCELLED" && canCancelStay) {
      actions.push({ label: "Cancel", tone: "danger", onClick: () => runStatus(stay, "CANCELLED") });
    }
    return actions;
  };

  if (staysQuery.isLoading) return <PageLoader />;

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
            placeholder="Search by number or guest…"
            className="pl-9"
            aria-label="Search stays"
          />
        </div>
        <div className="flex gap-3">
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter stays by status"
          >
            <option value="">All statuses</option>
            {STAY_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.toLowerCase().replace(/_/g, " ")}
              </option>
            ))}
          </Select>
          {canCreateStay ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden />
              New stay
            </Button>
          ) : null}
        </div>
      </div>

      {staysQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load stays.</Card>
      ) : staysQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No stays yet.</Card>
      ) : (
        <div className="space-y-3">
          {staysQuery.data?.map((stay) => (
            <Card key={stay.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums text-ink">{stay.bookingNumber}</span>
                  <Badge tone={statusTone[stay.status] ?? "neutral"}>
                    {stay.status.toLowerCase().replace(/_/g, " ")}
                  </Badge>
                </div>
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatMoney(stay.totalAmount, currency)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewing(stay);
                  setViewingError(null);
                }}
                className="mt-2 block w-full text-left"
              >
                <p className="text-base font-medium text-ink">
                  {stay.customer?.name ?? "Walk-in"}
                  {stay.guests ? (
                    <span className="ml-2 text-sm font-normal text-ink-muted">· {stay.guests} guests</span>
                  ) : null}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <BedDouble className="h-3.5 w-3.5" aria-hidden />
                    {stay.room?.name ?? "—"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                    {formatDate(stay.startAt)} → {formatDate(stay.endAt)}
                  </span>
                  <span>{stay.nights} {stay.nights === 1 ? "night" : "nights"}</span>
                </p>
              </button>
              {actionsFor(stay).length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                  {actionsFor(stay).map((action) => (
                    <Button
                      key={action.label}
                      variant={action.tone}
                      size="sm"
                      onClick={action.onClick}
                      disabled={stayStatus.isPending}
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

      {/* New stay */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="New stay">
        <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Guest" htmlFor="stay-customer">
              <Select id="stay-customer" {...form.register("customerId")}>
                <option value="">Walk-in / no customer</option>
                {customersQuery.data?.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.phone ? ` · ${customer.phone}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Branch" htmlFor="stay-branch" required>
              <Select id="stay-branch" {...form.register("branchId")}>
                {businessQuery.data?.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Room" htmlFor="stay-room" required>
            <Select id="stay-room" {...form.register("roomId")}>
              <option value="">Select room…</option>
              {roomsQuery.data?.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} · {room.branch.name} · {room.baseRate != null ? formatMoney(room.baseRate, currency) : "—"}/night
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Check-in" htmlFor="stay-checkin" required>
              <Input id="stay-checkin" type="datetime-local" {...form.register("checkIn")} />
            </Field>
            <Field label="Check-out" htmlFor="stay-checkout" required>
              <Input id="stay-checkout" type="datetime-local" {...form.register("checkOut")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Guests" htmlFor="stay-guests">
              <Input id="stay-guests" type="number" min={1} placeholder="e.g. 2" {...form.register("guests")} />
            </Field>
            <Field label="Deposit" htmlFor="stay-deposit" hint="Priced at room rate × nights">
              <Input id="stay-deposit" type="number" min={0} placeholder="0" {...form.register("depositAmount")} />
            </Field>
          </div>
          <Field label="Note" htmlFor="stay-note">
            <Textarea id="stay-note" rows={2} placeholder="Guest requests, arrival time…" {...form.register("note")} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createStay.isPending}>
              {createStay.isPending ? "Creating…" : "Create stay"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Stay detail */}
      <Modal open={viewing !== null} onClose={() => setViewing(null)} title={viewing?.bookingNumber ?? ""}>
        {viewing ? (
          <div className="space-y-4">
            <ErrorBanner message={viewingError} />
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone[viewing.status] ?? "neutral"}>
                {viewing.status.toLowerCase().replace(/_/g, " ")}
              </Badge>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Guest</dt>
                <dd className="text-right font-medium">{viewing.customer?.name ?? "Walk-in"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Room</dt>
                <dd className="text-right">{viewing.room?.name ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Check-in</dt>
                <dd className="text-right">{formatDate(viewing.startAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Check-out</dt>
                <dd className="text-right">{formatDate(viewing.endAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Nights</dt>
                <dd className="text-right font-medium">{viewing.nights}</dd>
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
                  disabled={stayStatus.isPending}
                >
                  {action.label}
                </Button>
              ))}
            </div>
            {canDeleteStay && viewing.status !== "CHECKED_IN" && viewing.status !== "COMPLETED" ? (
              <div className="border-t border-border pt-3">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    if (window.confirm(`Delete stay ${viewing.bookingNumber}?`)) {
                      deleteStay.mutate(viewing.id);
                      setViewing(null);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete stay
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- Rooms

interface RoomsTabProps {
  currency: string;
  canManageRoomTypes: boolean;
}

function RoomsTab({ currency, canManageRoomTypes }: RoomsTabProps) {
  const [view, setView] = useState<"rooms" | "types">("rooms");
  const [typeFormOpen, setTypeFormOpen] = useState(false);
  const [editingType, setEditingType] = useState<RoomType | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const roomsQuery = useRooms();
  const roomTypesQuery = useRoomTypes();
  const createRoomType = useCreateRoomType();
  const updateRoomType = useUpdateRoomType();
  const deleteRoomType = useDeleteRoomType();

  const form = useForm<{
    name: string;
    description: string;
    capacityAdults: string;
    capacityChildren: string;
    baseRate: string;
    amenities: string;
    active: boolean;
  }>({
    defaultValues: {
      name: "",
      description: "",
      capacityAdults: "",
      capacityChildren: "",
      baseRate: "",
      amenities: "",
      active: true,
    },
  });

  const openCreate = () => {
    form.reset({
      name: "",
      description: "",
      capacityAdults: "",
      capacityChildren: "",
      baseRate: "",
      amenities: "",
      active: true,
    });
    setEditingType(null);
    setFormError(null);
    setTypeFormOpen(true);
  };

  const openEdit = (roomType: RoomType) => {
    form.reset({
      name: roomType.name,
      description: roomType.description ?? "",
      capacityAdults: roomType.capacityAdults != null ? String(roomType.capacityAdults) : "",
      capacityChildren: roomType.capacityChildren != null ? String(roomType.capacityChildren) : "",
      baseRate: roomType.baseRate != null ? String(roomType.baseRate) : "",
      amenities: roomType.amenities.join(", "),
      active: roomType.active,
    });
    setEditingType(roomType);
    setFormError(null);
    setTypeFormOpen(true);
  };

  const submit = (values: {
    name: string;
    description: string;
    capacityAdults: string;
    capacityChildren: string;
    baseRate: string;
    amenities: string;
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
      capacityAdults: values.capacityAdults ? Number(values.capacityAdults) : null,
      capacityChildren: values.capacityChildren ? Number(values.capacityChildren) : null,
      baseRate: values.baseRate ? Number(values.baseRate) : null,
      amenities: values.amenities
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      active: values.active,
    };
    if (editingType) {
      updateRoomType.mutate(
        { id: editingType.id, input: base },
        {
          onSuccess: () => setTypeFormOpen(false),
          onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not save room type"),
        },
      );
    } else {
      createRoomType.mutate(base, {
        onSuccess: () => setTypeFormOpen(false),
        onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not save room type"),
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-md border border-border bg-surface p-1">
          {(
            [
              ["rooms", "Rooms"],
              ["types", "Room types"],
            ] as [typeof view, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setView(key)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                view === key ? "bg-primary-soft text-primary" : "text-ink-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "types" && canManageRoomTypes ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            New room type
          </Button>
        ) : null}
      </div>

      {view === "rooms" ? (
        roomsQuery.isLoading ? (
          <PageLoader />
        ) : roomsQuery.data?.length === 0 ? (
          <Card className="p-6 text-center text-sm text-ink-faint">No rooms yet.</Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {roomsQuery.data?.map((room) => (
              <Card key={room.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BedDouble className="h-4 w-4 text-primary" aria-hidden />
                    <p className="text-sm font-semibold">{room.name}</p>
                  </div>
                  <Badge tone={roomTone[room.status] ?? "neutral"}>
                    {room.status.toLowerCase().replace(/_/g, " ")}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{room.branch.name}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
                  <span>{room.capacity != null ? `${room.capacity} guests` : "—"}</span>
                  <span className="tabular-nums">
                    {room.baseRate != null ? `${formatMoney(room.baseRate, currency)}/night` : "—"}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : roomTypesQuery.isLoading ? (
        <PageLoader />
      ) : roomTypesQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No room types yet.</Card>
      ) : (
        <div className="space-y-3">
          {roomTypesQuery.data?.map((roomType) => (
            <Card key={roomType.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold">{roomType.name}</p>
                  <Badge tone={roomType.active ? "success" : "neutral"}>
                    {roomType.active ? "active" : "inactive"}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  {roomType.baseRate != null ? (
                    <span className="text-sm font-semibold tabular-nums">
                      {formatMoney(roomType.baseRate, currency)}
                    </span>
                  ) : null}
                  {canManageRoomTypes ? (
                    <>
                      <Button variant="secondary" size="sm" onClick={() => openEdit(roomType)}>
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (window.confirm(`Delete room type "${roomType.name}"?`)) {
                            deleteRoomType.mutate(roomType.id);
                          }
                        }}
                        aria-label={`Delete ${roomType.name}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                {roomType.capacityAdults != null ? `${roomType.capacityAdults} adults` : ""}
                {roomType.capacityChildren != null ? ` · ${roomType.capacityChildren} children` : ""}
              </p>
              {roomType.amenities.length > 0 ? (
                <p className="mt-2 text-xs text-ink-faint">{roomType.amenities.join(", ")}</p>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={typeFormOpen}
        onClose={() => setTypeFormOpen(false)}
        title={editingType ? `Edit ${editingType.name}` : "New room type"}
      >
        <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Name" htmlFor="rt-name" required>
            <Input id="rt-name" placeholder="e.g. Deluxe" {...form.register("name")} />
          </Field>
          <Field label="Description" htmlFor="rt-desc">
            <Textarea id="rt-desc" rows={2} {...form.register("description")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Adults" htmlFor="rt-adults">
              <Input id="rt-adults" type="number" min={1} {...form.register("capacityAdults")} />
            </Field>
            <Field label="Children" htmlFor="rt-children">
              <Input id="rt-children" type="number" min={0} {...form.register("capacityChildren")} />
            </Field>
          </div>
          <Field label="Base rate (per night)" htmlFor="rt-rate" hint="Used to price stays automatically">
            <Input id="rt-rate" type="number" min={0} {...form.register("baseRate")} />
          </Field>
          <Field label="Amenities" htmlFor="rt-amenities" hint="Comma-separated, e.g. WiFi, AC, Mini bar">
            <Input id="rt-amenities" {...form.register("amenities")} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-4 w-4 accent-primary" {...form.register("active")} />
            Active
          </label>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setTypeFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createRoomType.isPending || updateRoomType.isPending}>
              {createRoomType.isPending || updateRoomType.isPending
                ? "Saving…"
                : editingType
                  ? "Save changes"
                  : "Create room type"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- Housekeeping

interface HousekeepingTabProps {
  canHousekeeping: boolean;
}

function HousekeepingTab({ canHousekeeping }: HousekeepingTabProps) {
  const [statusFilter, setStatusFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const tasksQuery = useHousekeeping({ status: statusFilter || undefined });
  const roomsQuery = useRooms();
  const createTask = useCreateHousekeepingTask();
  const taskStatus = useHousekeepingStatus();

  const form = useForm<{
    resourceId: string;
    type: (typeof HOUSEKEEPING_TYPES)[number];
    priority: (typeof HOUSEKEEPING_PRIORITIES)[number];
    note: string;
  }>({
    defaultValues: {
      resourceId: "",
      type: "CLEANING",
      priority: "MEDIUM",
      note: "",
    },
  });

  const openCreate = () => {
    form.reset({ resourceId: "", type: "CLEANING", priority: "MEDIUM", note: "" });
    setFormError(null);
    setFormOpen(true);
  };

  const submit = (values: {
    resourceId: string;
    type: (typeof HOUSEKEEPING_TYPES)[number];
    priority: (typeof HOUSEKEEPING_PRIORITIES)[number];
    note: string;
  }) => {
    setFormError(null);
    if (!values.resourceId) {
      setFormError("Select a room");
      return;
    }
    createTask.mutate(
      {
        resourceId: values.resourceId,
        type: values.type,
        priority: values.priority,
        note: values.note || null,
      },
      {
        onSuccess: () => setFormOpen(false),
        onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not create task"),
      },
    );
  };

  if (tasksQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-3">
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter housekeeping tasks"
          >
            <option value="">All statuses</option>
            {HOUSEKEEPING_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.toLowerCase().replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </div>
        {canHousekeeping ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            New task
          </Button>
        ) : null}
      </div>

      {tasksQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load housekeeping tasks.</Card>
      ) : tasksQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No housekeeping tasks.</Card>
      ) : (
        <div className="space-y-3">
          {tasksQuery.data?.map((task) => (
            <Card key={task.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-ink">{task.resource.name}</span>
                  <Badge tone="neutral">{task.type.toLowerCase().replace(/_/g, " ")}</Badge>
                  <Badge tone={priorityTone[task.priority] ?? "neutral"}>{task.priority.toLowerCase()}</Badge>
                  <Badge tone={taskTone[task.status] ?? "neutral"}>
                    {task.status.toLowerCase().replace(/_/g, " ")}
                  </Badge>
                </div>
                <span className="text-xs text-ink-muted">
                  {task.assignee ? task.assignee.name : "Unassigned"}
                </span>
              </div>
              {task.note ? <p className="mt-1 text-sm text-ink-muted">{task.note}</p> : null}
              {task.scheduledAt ? (
                <p className="mt-1 text-xs text-ink-faint">Scheduled {formatDate(task.scheduledAt)}</p>
              ) : null}
              {task.completedAt ? (
                <p className="mt-1 text-xs text-ink-faint">Completed {formatDate(task.completedAt)}</p>
              ) : null}
              {canHousekeeping ? (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                  {task.status === "PENDING" ? (
                    <Button size="sm" onClick={() => taskStatus.mutate({ id: task.id, input: { status: "IN_PROGRESS" } })} disabled={taskStatus.isPending}>
                      Start
                    </Button>
                  ) : null}
                  {task.status === "IN_PROGRESS" || task.status === "PENDING" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => taskStatus.mutate({ id: task.id, input: { status: "COMPLETED" } })}
                      disabled={taskStatus.isPending}
                    >
                      Complete
                    </Button>
                  ) : null}
                  {task.status !== "COMPLETED" && task.status !== "CANCELLED" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => taskStatus.mutate({ id: task.id, input: { status: "CANCELLED" } })}
                      disabled={taskStatus.isPending}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="New housekeeping task">
        <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Room" htmlFor="task-room" required>
            <Select id="task-room" {...form.register("resourceId")}>
              <option value="">Select room…</option>
              {roomsQuery.data?.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} · {room.branch.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor="task-type">
              <Select id="task-type" {...form.register("type")}>
                {HOUSEKEEPING_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.toLowerCase().replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" htmlFor="task-priority">
              <Select id="task-priority" {...form.register("priority")}>
                {HOUSEKEEPING_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority.toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Note" htmlFor="task-note">
            <Textarea id="task-note" rows={2} {...form.register("note")} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createTask.isPending}>
              {createTask.isPending ? "Creating…" : "Create task"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
