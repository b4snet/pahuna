import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router";
import { CalendarDays, Plus, Search, Trash2 } from "lucide-react";
import type {
  Booking,
  BookingCreateInput,
  BookingUpdateInput,
  BusinessDetails,
  Customer,
  Package as PackageModel,
  Resource,
  Service,
} from "@pahuna/shared";
import { BOOKING_SOURCES, BOOKING_STATUSES, BOOKING_TYPES } from "@pahuna/shared";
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
import {
  useBookingStatus,
  useBookings,
  useCreateBooking,
  useDeleteBooking,
  useUpdateBooking,
} from "./useBookings";

interface BusinessResponse {
  data: BusinessDetails;
}
interface CustomersResponse {
  data: Customer[];
}
interface ResourcesResponse {
  data: Resource[];
}
interface ServicesResponse {
  data: Service[];
}
interface PackagesResponse {
  data: PackageModel[];
}

const statusTone: Record<string, BadgeTone> = {
  PENDING: "warning",
  CONFIRMED: "info",
  CHECKED_IN: "success",
  COMPLETED: "neutral",
  CANCELLED: "danger",
  NO_SHOW: "neutral",
  REJECTED: "danger",
};

const typeTone: Record<string, BadgeTone> = {
  EVENT: "info",
  RESERVATION: "warning",
  STAY: "success",
  DINING: "neutral",
};

const payTone: Record<string, BadgeTone> = {
  PAID: "success",
  PARTIAL: "warning",
  UNPAID: "danger",
  REFUNDED: "neutral",
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
      {message}
    </div>
  );
}

interface ConflictDetails {
  resourceName?: string;
  bookingNumber?: string | null;
  startAt?: string;
  endAt?: string;
}

function conflictMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Could not save booking";
  if (error.code === "RESOURCE_CONFLICT" && Array.isArray((error.details as { conflicts?: ConflictDetails[] })?.conflicts)) {
    const conflicts = (error.details as { conflicts: ConflictDetails[] }).conflicts;
    const lines = conflicts.map((c) => {
      const when = c.startAt ? ` ${formatDateTime(c.startAt)}` : "";
      const ref = c.bookingNumber ? ` (overlaps ${c.bookingNumber})` : "";
      return `• ${c.resourceName}${when}${ref}`;
    });
    return `Resource conflict — already booked:\n${lines.join("\n")}`;
  }
  return error.message;
}

interface ServiceRow {
  serviceId: string;
  quantity: string;
  unitPrice: string;
}
interface PackageRow {
  packageId: string;
  quantity: string;
  price: string;
}

export function BookingsPage() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [debounced, setDebounced] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [viewing, setViewing] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [viewingError, setViewingError] = useState<string | null>(null);

  const [selectedResourceIds, setSelectedResourceIds] = useState<string[]>([]);
  const [serviceRows, setServiceRows] = useState<ServiceRow[]>([]);
  const [packageRows, setPackageRows] = useState<PackageRow[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const bookingsQuery = useBookings({
    search: debounced,
    status: statusFilter || undefined,
    type: typeFilter || undefined,
  });

  const businessQuery = useQuery({
    queryKey: ["business"],
    queryFn: () => api<BusinessResponse>("/business").then((r) => r.data),
  });
  const customersQuery = useQuery({
    queryKey: ["customers"],
    queryFn: () => api<CustomersResponse>("/customers").then((r) => r.data),
  });
  const resourcesQuery = useQuery({
    queryKey: ["resources", { active: true }],
    queryFn: () => api<ResourcesResponse>("/resources").then((r) => r.data.filter((r) => r.active)),
  });
  const servicesQuery = useQuery({
    queryKey: ["catalog", "services"],
    queryFn: () => api<ServicesResponse>("/catalog/services").then((r) => r.data.filter((s) => s.active)),
  });
  const packagesQuery = useQuery({
    queryKey: ["catalog", "packages"],
    queryFn: () => api<PackagesResponse>("/catalog/packages").then((r) => r.data.filter((p) => p.active)),
  });

  const createBooking = useCreateBooking();
  const updateBooking = useUpdateBooking();
  const bookingStatus = useBookingStatus();
  const deleteBooking = useDeleteBooking();

  const canCreate = can("bookings:create");
  const canUpdate = can("bookings:update");
  const canCancel = can("bookings:cancel");
  const canConfirm = can("bookings:confirm");
  const canComplete = can("bookings:complete");
  const canDelete = can("bookings:delete");

  const branches = businessQuery.data?.branches ?? [];

  const form = useForm<{
    type: (typeof BOOKING_TYPES)[number];
    customerId: string;
    branchId: string;
    startAt: string;
    endAt: string;
    guests: string;
    source: (typeof BOOKING_SOURCES)[number];
    note: string;
    totalAmount: string;
    depositAmount: string;
  }>({
    defaultValues: {
      type: "RESERVATION",
      customerId: "",
      branchId: "",
      startAt: "",
      endAt: "",
      guests: "",
      source: "STAFF",
      note: "",
      totalAmount: "",
      depositAmount: "",
    },
  });

  const toDateTimeLocal = (iso: string) => {
    const date = new Date(iso);
    const offset = date.getTimezoneOffset();
    const local = new Date(date.getTime() - offset * 60_000);
    return local.toISOString().slice(0, 16);
  };

  const openCreate = () => {
    form.reset({
      type: "RESERVATION",
      customerId: "",
      branchId: branches[0]?.id ?? "",
      startAt: "",
      endAt: "",
      guests: "",
      source: "STAFF",
      note: "",
      totalAmount: "",
      depositAmount: "",
    });
    setSelectedResourceIds([]);
    setServiceRows([]);
    setPackageRows([]);
    setFormError(null);
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (booking: Booking) => {
    form.reset({
      type: booking.type as (typeof BOOKING_TYPES)[number],
      customerId: booking.customer?.id ?? "",
      branchId: booking.branch?.id ?? "",
      startAt: toDateTimeLocal(booking.startAt),
      endAt: toDateTimeLocal(booking.endAt),
      guests: booking.guests ? String(booking.guests) : "",
      source: booking.source as (typeof BOOKING_SOURCES)[number],
      note: booking.note ?? "",
      totalAmount: booking.totalAmount ? String(booking.totalAmount) : "",
      depositAmount: booking.depositAmount ? String(booking.depositAmount) : "",
    });
    setSelectedResourceIds(booking.resources.map((r) => r.resourceId));
    setServiceRows(
      booking.services.map((s) => ({
        serviceId: s.serviceId,
        quantity: String(s.quantity),
        unitPrice: String(s.unitPrice),
      })),
    );
    setPackageRows(
      booking.packages.map((p) => ({
        packageId: p.packageId,
        quantity: String(p.quantity),
        price: String(p.price),
      })),
    );
    setFormError(null);
    setEditing(booking);
    setFormOpen(true);
  };

  const toggleResource = (resourceId: string) => {
    setSelectedResourceIds((current) =>
      current.includes(resourceId) ? current.filter((id) => id !== resourceId) : [...current, resourceId],
    );
  };

  const addServiceRow = () => {
    setServiceRows((rows) => [...rows, { serviceId: "", quantity: "1", unitPrice: "" }]);
  };
  const updateServiceRow = (index: number, patch: Partial<ServiceRow>) => {
    setServiceRows((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const removeServiceRow = (index: number) => {
    setServiceRows((rows) => rows.filter((_, i) => i !== index));
  };

  const addPackageRow = () => {
    setPackageRows((rows) => [...rows, { packageId: "", quantity: "1", price: "" }]);
  };
  const updatePackageRow = (index: number, patch: Partial<PackageRow>) => {
    setPackageRows((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const removePackageRow = (index: number) => {
    setPackageRows((rows) => rows.filter((_, i) => i !== index));
  };

  const submit = (values: {
    type: (typeof BOOKING_TYPES)[number];
    customerId: string;
    branchId: string;
    startAt: string;
    endAt: string;
    guests: string;
    source: (typeof BOOKING_SOURCES)[number];
    note: string;
    totalAmount: string;
    depositAmount: string;
  }) => {
    setFormError(null);
    if (!values.startAt || !values.endAt) {
      setFormError("Start and end time are required");
      return;
    }
    if (!values.branchId) {
      setFormError("Select a branch");
      return;
    }
    if (new Date(values.endAt) <= new Date(values.startAt)) {
      setFormError("End time must be after start time");
      return;
    }

    const resources = resourcesQuery.data ?? [];
    const resourcesPayload = selectedResourceIds
      .map((resourceId) => {
        const resource = resources.find((r) => r.id === resourceId);
        return { resourceId, price: resource?.baseRate ?? 0 };
      });

    const servicesPayload = serviceRows
      .filter((row) => row.serviceId)
      .map((row) => ({
        serviceId: row.serviceId,
        quantity: Number(row.quantity) || 1,
        unitPrice: Number(row.unitPrice) || 0,
      }));

    const packagesPayload = packageRows
      .filter((row) => row.packageId)
      .map((row) => ({
        packageId: row.packageId,
        quantity: Number(row.quantity) || 1,
        price: Number(row.price) || 0,
      }));

    const base: BookingCreateInput = {
      type: values.type,
      customerId: values.customerId || null,
      branchId: values.branchId,
      startAt: new Date(values.startAt),
      endAt: new Date(values.endAt),
      guests: values.guests ? Number(values.guests) : null,
      note: values.note || null,
      source: values.source,
      totalAmount: values.totalAmount ? Number(values.totalAmount) : null,
      depositAmount: values.depositAmount ? Number(values.depositAmount) : null,
      resources: resourcesPayload,
      services: servicesPayload,
      packages: packagesPayload,
    };

    if (editing) {
      const input: BookingUpdateInput = {
        type: base.type,
        customerId: base.customerId,
        branchId: base.branchId,
        startAt: base.startAt,
        endAt: base.endAt,
        guests: base.guests,
        note: base.note,
        source: base.source,
        totalAmount: base.totalAmount,
        depositAmount: base.depositAmount,
        resources: base.resources,
        services: base.services,
        packages: base.packages,
      };
      updateBooking.mutate(
        { id: editing.id, input },
        {
          onSuccess: () => {
            setFormOpen(false);
            setEditing(null);
          },
          onError: (error) => setFormError(conflictMessage(error)),
        },
      );
    } else {
      createBooking.mutate(base, {
        onSuccess: () => {
          setFormOpen(false);
          setEditing(null);
        },
        onError: (error) => setFormError(conflictMessage(error)),
      });
    }
  };

  const runStatus = (
    booking: Booking,
    status: (typeof import("@pahuna/shared").BOOKING_STATUSES)[number],
    reason?: string,
  ) => {
    bookingStatus.mutate(
      { id: booking.id, input: { status, reason: reason ?? null } },
      {
        onSuccess: () => {
          setCancelling(null);
          setCancelReason("");
          setViewing(null);
        },
        onError: (error) => setViewingError(error instanceof ApiError ? error.message : "Could not update status"),
      },
    );
  };

  const actionsFor = (booking: Booking) => {
    const actions: { label: string; tone: "primary" | "secondary" | "danger"; disabled: boolean; onClick: () => void }[] = [];
    if (booking.status === "PENDING" && canConfirm) {
      actions.push({ label: "Confirm", tone: "primary", disabled: bookingStatus.isPending, onClick: () => runStatus(booking, "CONFIRMED") });
    }
    if (booking.status === "PENDING" && canUpdate) {
      actions.push({ label: "Reject", tone: "secondary", disabled: bookingStatus.isPending, onClick: () => runStatus(booking, "REJECTED") });
    }
    if ((booking.status === "PENDING" || booking.status === "CONFIRMED") && canUpdate) {
      actions.push({ label: "Check in", tone: "secondary", disabled: bookingStatus.isPending, onClick: () => runStatus(booking, "CHECKED_IN") });
      actions.push({ label: "No-show", tone: "secondary", disabled: bookingStatus.isPending, onClick: () => runStatus(booking, "NO_SHOW") });
    }
    if ((booking.status === "CONFIRMED" || booking.status === "CHECKED_IN") && canComplete) {
      actions.push({ label: "Complete", tone: "secondary", disabled: bookingStatus.isPending, onClick: () => runStatus(booking, "COMPLETED") });
    }
    if (booking.status !== "CANCELLED" && booking.status !== "REJECTED" && booking.status !== "COMPLETED" && canCancel) {
      actions.push({ label: "Cancel", tone: "danger", disabled: bookingStatus.isPending, onClick: () => { setCancelling(booking); setCancelReason(""); } });
    }
    return actions;
  };

  const actionButtons = (booking: Booking) => (
    <div className="flex flex-wrap gap-2">
      {actionsFor(booking).map((action) => (
        <Button key={action.label} variant={action.tone} size="sm" onClick={action.onClick} disabled={action.disabled}>
          {action.label}
        </Button>
      ))}
    </div>
  );

  if (bookingsQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Bookings</h1>
          <p className="mt-1 text-sm text-ink-muted">Reservations, events and stays with availability checks.</p>
        </div>
        {canCreate ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            New booking
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by number or customer…"
            className="pl-9"
            aria-label="Search bookings"
          />
        </div>
        <div className="flex gap-3">
          <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            {BOOKING_TYPES.map((type) => (
              <option key={type} value={type}>
                {type.toLowerCase()}
              </option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {BOOKING_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.toLowerCase().replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {bookingsQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load bookings.</Card>
      ) : bookingsQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No bookings yet.</Card>
      ) : (
        <div className="space-y-3">
          {bookingsQuery.data?.map((booking) => (
            <Card key={booking.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums text-ink">{booking.bookingNumber}</span>
                  <Badge tone={statusTone[booking.status] ?? "neutral"}>{booking.status.toLowerCase().replace(/_/g, " ")}</Badge>
                  <Badge tone={typeTone[booking.type] ?? "neutral"}>{booking.type.toLowerCase()}</Badge>
                </div>
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatMoney(booking.totalAmount, currency)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewing(booking);
                  setViewingError(null);
                }}
                className="mt-2 block w-full text-left"
              >
                <p className="text-base font-medium text-ink">
                  {booking.customer?.name ?? "Walk-in"}
                  {booking.guests ? <span className="ml-2 text-sm font-normal text-ink-muted">· {booking.guests} guests</span> : null}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                    {formatDateTime(booking.startAt)} – {new Date(booking.endAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  {booking.branch ? <span>{booking.branch.name}</span> : null}
                </p>
                {booking.resources.length > 0 ? (
                  <p className="mt-1 truncate text-xs text-ink-faint">
                    {booking.resources.map((r) => r.resourceName).join(", ")}
                  </p>
                ) : null}
              </button>
              <div className="mt-3 border-t border-border pt-3">
                {actionButtons(booking)}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit ${editing.bookingNumber}` : "New booking"}>
        <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor="bk-type" required>
              <Select id="bk-type" {...form.register("type")}>
                {BOOKING_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Branch" htmlFor="bk-branch" required>
              <Select id="bk-branch" {...form.register("branchId")}>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer" htmlFor="bk-customer">
              <Select id="bk-customer" {...form.register("customerId")}>
                <option value="">Walk-in / no customer</option>
                {customersQuery.data?.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.phone ? ` · ${customer.phone}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Source" htmlFor="bk-source">
              <Select id="bk-source" {...form.register("source")}>
                {BOOKING_SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {source.toLowerCase().replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts" htmlFor="bk-start" required error={form.formState.errors.startAt?.message}>
              <Input id="bk-start" type="datetime-local" {...form.register("startAt")} />
            </Field>
            <Field label="Ends" htmlFor="bk-end" required error={form.formState.errors.endAt?.message}>
              <Input id="bk-end" type="datetime-local" {...form.register("endAt")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Guests" htmlFor="bk-guests">
              <Input id="bk-guests" type="number" min={1} placeholder="e.g. 120" {...form.register("guests")} />
            </Field>
            <Field label="Total amount" htmlFor="bk-total" hint="Leave blank to auto-calculate">
              <Input id="bk-total" type="number" min={0} placeholder="0" {...form.register("totalAmount")} />
            </Field>
            <Field label="Deposit" htmlFor="bk-deposit">
              <Input id="bk-deposit" type="number" min={0} placeholder="0" {...form.register("depositAmount")} />
            </Field>
          </div>
          <Field label="Note" htmlFor="bk-note">
            <Textarea id="bk-note" rows={2} placeholder="Guest requests, occasion…" {...form.register("note")} />
          </Field>

          <fieldset className="space-y-2 border-t border-border pt-3">
            <legend className="text-sm font-semibold text-ink">Resources</legend>
            {resourcesQuery.data?.length === 0 ? (
              <p className="text-xs text-ink-faint">No resources available.</p>
            ) : (
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {resourcesQuery.data?.map((resource) => (
                  <label key={resource.id} className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={selectedResourceIds.includes(resource.id)}
                      onChange={() => toggleResource(resource.id)}
                    />
                    <span className="min-w-0 flex-1 truncate">{resource.name}</span>
                    {resource.baseRate != null ? (
                      <span className="shrink-0 text-xs tabular-nums text-ink-muted">{formatMoney(resource.baseRate, currency)}</span>
                    ) : null}
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="space-y-2 border-t border-border pt-3">
            <legend className="text-sm font-semibold text-ink">Services</legend>
            {serviceRows.map((row, index) => (
              <div key={index} className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Field label={index === 0 ? "Service" : undefined} htmlFor={`bk-svc-${index}`}>
                    <Select
                      id={`bk-svc-${index}`}
                      value={row.serviceId}
                      onChange={(event) => {
                        const service = servicesQuery.data?.find((s) => s.id === event.target.value);
                        updateServiceRow(index, {
                          serviceId: event.target.value,
                          unitPrice: service ? String(service.price) : row.unitPrice,
                        });
                      }}
                    >
                      <option value="">Select service…</option>
                      {servicesQuery.data?.map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.name} · {formatMoney(service.price, currency)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="w-20">
                  <Field label={index === 0 ? "Qty" : undefined} htmlFor={`bk-svc-qty-${index}`}>
                    <Input
                      id={`bk-svc-qty-${index}`}
                      type="number"
                      min={1}
                      value={row.quantity}
                      onChange={(event) => updateServiceRow(index, { quantity: event.target.value })}
                    />
                  </Field>
                </div>
                <div className="w-28">
                  <Field label={index === 0 ? "Unit price" : undefined} htmlFor={`bk-svc-price-${index}`}>
                    <Input
                      id={`bk-svc-price-${index}`}
                      type="number"
                      min={0}
                      value={row.unitPrice}
                      onChange={(event) => updateServiceRow(index, { unitPrice: event.target.value })}
                    />
                  </Field>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => removeServiceRow(index)} aria-label="Remove service">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            ))}
            <Button type="button" variant="secondary" size="sm" onClick={addServiceRow}>
              Add service
            </Button>
          </fieldset>

          <fieldset className="space-y-2 border-t border-border pt-3">
            <legend className="text-sm font-semibold text-ink">Packages</legend>
            {packageRows.map((row, index) => (
              <div key={index} className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Field label={index === 0 ? "Package" : undefined} htmlFor={`bk-pkg-${index}`}>
                    <Select
                      id={`bk-pkg-${index}`}
                      value={row.packageId}
                      onChange={(event) => {
                        const pkg = packagesQuery.data?.find((p) => p.id === event.target.value);
                        updatePackageRow(index, {
                          packageId: event.target.value,
                          price: pkg?.basePrice ? String(pkg.basePrice) : row.price,
                        });
                      }}
                    >
                      <option value="">Select package…</option>
                      {packagesQuery.data?.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.name} · {formatMoney(pkg.basePrice ?? 0, currency)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="w-20">
                  <Field label={index === 0 ? "Qty" : undefined} htmlFor={`bk-pkg-qty-${index}`}>
                    <Input
                      id={`bk-pkg-qty-${index}`}
                      type="number"
                      min={1}
                      value={row.quantity}
                      onChange={(event) => updatePackageRow(index, { quantity: event.target.value })}
                    />
                  </Field>
                </div>
                <div className="w-28">
                  <Field label={index === 0 ? "Price" : undefined} htmlFor={`bk-pkg-price-${index}`}>
                    <Input
                      id={`bk-pkg-price-${index}`}
                      type="number"
                      min={0}
                      value={row.price}
                      onChange={(event) => updatePackageRow(index, { price: event.target.value })}
                    />
                  </Field>
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => removePackageRow(index)} aria-label="Remove package">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            ))}
            <Button type="button" variant="secondary" size="sm" onClick={addPackageRow}>
              Add package
            </Button>
          </fieldset>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createBooking.isPending || updateBooking.isPending}>
              {createBooking.isPending || updateBooking.isPending
                ? "Saving…"
                : editing
                  ? "Save changes"
                  : "Create booking"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Detail */}
      <Modal open={viewing !== null} onClose={() => setViewing(null)} title={viewing?.bookingNumber ?? ""}>
        {viewing ? (
          <div className="space-y-4">
            <ErrorBanner message={viewingError} />
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone[viewing.status] ?? "neutral"}>{viewing.status.toLowerCase().replace(/_/g, " ")}</Badge>
              <Badge tone={typeTone[viewing.type] ?? "neutral"}>{viewing.type.toLowerCase()}</Badge>
              <Badge tone={payTone[viewing.paymentStatus] ?? "neutral"}>{viewing.paymentStatus.toLowerCase()}</Badge>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Customer</dt>
                <dd className="text-right font-medium">{viewing.customer?.name ?? "Walk-in"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">When</dt>
                <dd className="text-right">{formatDateTime(viewing.startAt)} – {new Date(viewing.endAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</dd>
              </div>
              {viewing.guests ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">Guests</dt>
                  <dd className="text-right font-medium">{viewing.guests}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Branch</dt>
                <dd className="text-right">{viewing.branch?.name ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Created by</dt>
                <dd className="text-right">{viewing.createdBy.name}</dd>
              </div>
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
            {viewing.resources.length > 0 ? (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Resources</p>
                <ul className="space-y-1 text-sm">
                  {viewing.resources.map((resource) => (
                    <li key={resource.id} className="flex justify-between gap-4">
                      <span>{resource.resourceName}</span>
                      <span className="tabular-nums text-ink-muted">{formatMoney(resource.price, currency)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {viewing.services.length > 0 ? (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Services</p>
                <ul className="space-y-1 text-sm">
                  {viewing.services.map((service) => (
                    <li key={service.id} className="flex justify-between gap-4">
                      <span>{service.serviceName} × {service.quantity}</span>
                      <span className="tabular-nums text-ink-muted">{formatMoney(service.unitPrice * service.quantity, currency)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {viewing.packages.length > 0 ? (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Packages</p>
                <ul className="space-y-1 text-sm">
                  {viewing.packages.map((pkg) => (
                    <li key={pkg.id} className="flex justify-between gap-4">
                      <span>{pkg.packageName} × {pkg.quantity}</span>
                      <span className="tabular-nums text-ink-muted">{formatMoney(pkg.price * pkg.quantity, currency)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="flex flex-wrap gap-2">{actionButtons(viewing)}</div>
              {canUpdate && viewing.status !== "COMPLETED" && viewing.status !== "CANCELLED" && viewing.status !== "REJECTED" ? (
                <Button variant="secondary" size="sm" onClick={() => { setViewing(null); openEdit(viewing); }}>
                  Edit
                </Button>
              ) : null}
            </div>
            {canDelete && viewing.status !== "CHECKED_IN" && viewing.status !== "COMPLETED" ? (
              <div className="border-t border-border pt-3">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    if (window.confirm(`Delete booking ${viewing.bookingNumber}?`)) {
                      deleteBooking.mutate(viewing.id);
                      setViewing(null);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete booking
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Cancel with reason */}
      <Modal open={cancelling !== null} onClose={() => setCancelling(null)} title={`Cancel ${cancelling?.bookingNumber ?? ""}`}>
        {cancelling ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              runStatus(cancelling, "CANCELLED", cancelReason.trim() || undefined);
            }}
            className="space-y-4"
          >
            <Field label="Reason" htmlFor="cancel-reason" hint="Optional — shown in the booking record">
              <Textarea
                id="cancel-reason"
                rows={3}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="e.g. Guest cancelled by phone"
              />
            </Field>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setCancelling(null)}>
                Keep booking
              </Button>
              <Button type="submit" variant="danger" disabled={bookingStatus.isPending}>
                {bookingStatus.isPending ? "Cancelling…" : "Cancel booking"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
