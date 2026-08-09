import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useParams } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarCheck2, CheckCircle2, MapPin, Phone } from "lucide-react";
import type { PortalAvailability, PortalBookingResult, PortalBusiness } from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { formatMoney } from "../../lib/utils";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Checkbox } from "../../components/ui/Checkbox";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { PageLoader } from "../../components/ui/Spinner";
import { Select } from "../../components/ui/Select";

interface BusinessResponse {
  data: PortalBusiness;
}
interface AvailabilityResponse {
  data: PortalAvailability;
}

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const bookingFormSchema = z.object({
  branchId: z.string().min(1),
  startAt: z.string().min(1),
  durationHours: z.coerce.number().int().min(1).max(48),
  guests: z.coerce.number().int().min(1).max(100_000).optional(),
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
  note: z.string().max(1000).optional(),
});

type BookingFormValues = z.input<typeof bookingFormSchema>;
type BookingFormOutput = z.output<typeof bookingFormSchema>;

interface AvailabilityState {
  resources: PortalAvailability["resources"];
  busy: PortalAvailability["busy"];
  blocked: PortalAvailability["blocked"];
  startAt: string;
  endAt: string;
}

function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong";
  if (error.code === "RESOURCE_CONFLICT" && Array.isArray((error.details as { conflicts?: unknown[] })?.conflicts)) {
    return "One or more selected options are no longer available. Try a different time.";
  }
  return error.message;
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PublicBookingPage() {
  const { slug = "" } = useParams();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [availability, setAvailability] = useState<AvailabilityState | null>(null);
  const [booking, setBooking] = useState<PortalBookingResult | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const businessQuery = useQuery({
    queryKey: ["public-business", slug],
    queryFn: () => api<BusinessResponse>(`/public/business/${slug}`).then((r) => r.data),
    retry: false,
  });

  const business = businessQuery.data;
  const firstBranch = business?.branches[0];

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<BookingFormValues, unknown, BookingFormOutput>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: {
      branchId: firstBranch?.id ?? "",
      durationHours: 2,
    },
  });

  const branchId = watch("branchId");
  const startAt = watch("startAt");
  const durationHours = watch("durationHours");

  const checkAvailability = useMutation({
    mutationFn: async (values: BookingFormValues) => {
      const from = new Date(values.startAt);
      const end = new Date(from.getTime() + (Number(values.durationHours) || 2) * 60 * 60 * 1000);
      const query = new URLSearchParams({
        branchId: values.branchId,
        from: from.toISOString(),
        to: end.toISOString(),
      });
      const res = await api<AvailabilityResponse>(`/public/business/${slug}/availability?${query.toString()}`);
      return { ...res.data, startAt: from.toISOString(), endAt: end.toISOString() };
    },
    onSuccess: (data) => {
      setAvailability(data);
      setSelectedIds([]);
      setFormError(null);
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const createBooking = useMutation({
    mutationFn: async () => {
      if (!availability) throw new ApiError(400, "UNKNOWN", "Check availability first");
      const res = await api<{ data: PortalBookingResult }>(`/public/business/${slug}/bookings`, {
        method: "POST",
        body: JSON.stringify({
          branchId,
          resourceIds: selectedIds,
          startAt: availability.startAt,
          endAt: availability.endAt,
          guests: Number(watch("guests")) || null,
          note: watch("note") || undefined,
          customer: {
            name: watch("name") || undefined,
            phone: watch("phone") || undefined,
            email: watch("email") || undefined,
          },
        }),
      });
      return res.data;
    },
    onSuccess: (data) => {
      setBooking(data);
    },
    onError: (error) => setFormError(errorMessage(error)),
  });

  const cancelBooking = useMutation({
    mutationFn: async (token: string) =>
      api<{ ok: boolean }>(`/public/bookings/${token}/cancel`, { method: "POST" }),
  });

  const selectedResources = availability?.resources.filter((r) => selectedIds.includes(r.id)) ?? [];
  const busyInWindow = (resourceId: string) =>
    availability?.busy.some((b) => b.resourceId === resourceId) ||
    availability?.blocked.some((b) => b.resourceId === resourceId) ||
    false;

  const toggleResource = (id: string) =>
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  if (businessQuery.isLoading) return <PageLoader />;
  if (businessQuery.isError) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-ink-muted">
          We couldn't find this business. Check the link or come back later.
        </p>
      </Card>
    );
  }

  if (!business) return null;

  // ---------- confirmation screen ----------
  if (booking) {
    const token = booking.accessToken;
    const canCancel = booking.status === "PENDING" || booking.status === "CONFIRMED";
    return (
      <div className="space-y-6">
        <Card className="p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">Booking requested</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {business.name} will confirm your request shortly.
          </p>
          <div className="mx-auto mt-4 w-fit rounded-md bg-surface-muted px-4 py-2">
            <span className="text-xs uppercase tracking-wide text-ink-muted">Booking number</span>
            <p className="text-lg font-semibold text-ink">{booking.bookingNumber}</p>
          </div>
          <dl className="mx-auto mt-5 max-w-sm space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Type</dt>
              <dd className="font-medium">{booking.type}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">From</dt>
              <dd className="font-medium">{formatWhen(booking.startAt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">To</dt>
              <dd className="font-medium">{formatWhen(booking.endAt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Guests</dt>
              <dd className="font-medium">{booking.guests ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-border pt-2">
              <dt className="text-ink-muted">Total</dt>
              <dd className="font-semibold">{formatMoney(booking.totalAmount, business.currency)}</dd>
            </div>
          </dl>
          {canCancel ? (
            <div className="mt-6">
              <Button
                variant="danger"
                disabled={cancelBooking.isPending}
                onClick={() => {
                  cancelBooking.mutate(token, {
                    onSuccess: () => {
                      setBooking(null);
                      setAvailability(null);
                      setSelectedIds([]);
                      reset({ branchId, durationHours: 2 });
                    },
                  });
                }}
              >
                Cancel this booking
              </Button>
              <p className="mt-2 text-xs text-ink-faint">
                This is a demo link. Save it if you need to manage this booking later.
              </p>
            </div>
          ) : null}
          {cancelBooking.isError ? (
            <p className="mt-3 text-sm text-danger">
              {cancelBooking.error instanceof ApiError ? cancelBooking.error.message : "Could not cancel"}
            </p>
          ) : null}
        </Card>
      </div>
    );
  }

  // ---------- form ----------
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{business.name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
          {business.address ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              {business.address}
            </span>
          ) : null}
          {business.phone ? (
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5" aria-hidden />
              {business.phone}
            </span>
          ) : null}
        </div>
      </header>

      <Card className="p-5">
        <form
          onSubmit={handleSubmit((values) => {
            if (!availability) {
              checkAvailability.mutate(values);
              return;
            }
            if (selectedIds.length === 0) {
              setFormError("Select at least one resource to book.");
              return;
            }
            createBooking.mutate();
          })}
          className="space-y-4"
          noValidate
        >
          {formError ? (
            <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
              {formError}
            </div>
          ) : null}

          {business.branches.length > 1 ? (
            <Field label="Location" htmlFor="pb-branch" error={errors.branchId?.message} required>
              <Select id="pb-branch" {...register("branchId")}>
                {business.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start time" htmlFor="pb-start" error={errors.startAt?.message} required>
              <Input
                id="pb-start"
                type="datetime-local"
                min={toLocalInput(new Date())}
                {...register("startAt")}
              />
            </Field>
            <Field label="Duration (hours)" htmlFor="pb-duration" error={errors.durationHours?.message} required>
              <Select id="pb-duration" {...register("durationHours")}>
                {[1, 2, 3, 4, 6, 8, 12, 24].map((hours) => (
                  <option key={hours} value={hours}>
                    {hours} {hours === 1 ? "hour" : "hours"}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {!availability ? (
            <Button type="submit" disabled={checkAvailability.isPending} className="w-full">
              {checkAvailability.isPending ? "Checking…" : "Check availability"}
            </Button>
          ) : null}
        </form>

        {availability ? (
          <div className="mt-6 space-y-4 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
                Choose what to book
              </h2>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  checkAvailability.mutate({
                    branchId,
                    startAt,
                    durationHours: Number(durationHours) || 2,
                    guests: Number(watch("guests")) || undefined,
                  })
                }
              >
                Refresh availability
              </Button>
            </div>
            <div className="divide-y divide-border">
              {availability.resources.length === 0 ? (
                <p className="py-4 text-center text-sm text-ink-faint">No bookable spaces right now.</p>
              ) : null}
              {availability.resources.map((resource) => {
                const busy = busyInWindow(resource.id);
                return (
                  <label
                    key={resource.id}
                    className={`flex items-start gap-3 px-1 py-3 ${busy ? "opacity-60" : "cursor-pointer"}`}
                  >
                    <Checkbox
                      checked={selectedIds.includes(resource.id)}
                      disabled={busy}
                      onChange={() => toggleResource(resource.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{resource.name}</span>
                      <span className="block text-xs text-ink-muted">
                        {resource.type}
                        {resource.capacity ? ` · up to ${resource.capacity} guests` : ""}
                        {busy ? " · unavailable in this window" : ""}
                      </span>
                    </span>
                    <span className="text-sm font-semibold text-ink">
                      {formatMoney(resource.baseRate, business.currency)}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Guests" htmlFor="pb-guests" error={errors.guests?.message}>
                <Input id="pb-guests" type="number" min={1} placeholder="How many guests?" {...register("guests")} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Your name" htmlFor="pb-name" error={errors.name?.message}>
                <Input id="pb-name" autoComplete="name" placeholder="Full name" {...register("name")} />
              </Field>
              <Field label="Phone" htmlFor="pb-phone" error={errors.phone?.message}>
                <Input id="pb-phone" autoComplete="tel" placeholder="+91 90000 00000" {...register("phone")} />
              </Field>
              <Field label="Email" htmlFor="pb-email" error={errors.email?.message} className="sm:col-span-2">
                <Input id="pb-email" type="email" autoComplete="email" placeholder="you@example.com" {...register("email")} />
              </Field>
            </div>

            <div className="rounded-md bg-surface-muted px-3 py-2 text-sm">
              <div className="flex justify-between">
                <span className="text-ink-muted">Estimated total</span>
                <span className="font-semibold">
                  {formatMoney(
                    selectedResources.reduce((sum, r) => sum + (r.baseRate ?? 0), 0),
                    business.currency,
                  )}
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-faint">
                You'll be asked to confirm your details when the business accepts.
              </p>
            </div>

            <div className="flex gap-3">
              <Button variant="secondary" onClick={() => setAvailability(null)}>
                Back
              </Button>
              <Button
                className="flex-1"
                disabled={createBooking.isPending || selectedIds.length === 0}
                onClick={() => createBooking.mutate()}
              >
                <CalendarCheck2 className="h-4 w-4" aria-hidden />
                {createBooking.isPending ? "Requesting…" : "Request booking"}
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
