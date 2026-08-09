import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Copy, ExternalLink, Link2, Plus, QrCode, RefreshCw, Trash2 } from "lucide-react";
import type { Booking, PortalLink, PortalSettings, Resource } from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { useAuthStore } from "../../lib/auth-store";
import { formatMoney, formatRelativeTime } from "../../lib/utils";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Checkbox } from "../../components/ui/Checkbox";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { PageLoader } from "../../components/ui/Spinner";
import { Select } from "../../components/ui/Select";

interface SettingsResponse {
  data: PortalSettings;
}
interface LinksResponse {
  data: PortalLink[];
}
interface BookingsResponse {
  data: Booking[];
}
interface ResourcesResponse {
  data: Resource[];
}

const statusTone: Record<string, BadgeTone> = {
  ACTIVE: "success",
  USED: "neutral",
  EXPIRED: "neutral",
  CANCELLED: "danger",
};

const paymentLinkSchema = z.object({
  bookingId: z.string().min(1),
  amountType: z.enum(["DEPOSIT", "REMAINING", "TOTAL"]),
  label: z.string().trim().max(120).optional(),
});

type PaymentLinkValues = z.infer<typeof paymentLinkSchema>;

const tableLinkSchema = z.object({
  resourceId: z.string().min(1),
  label: z.string().trim().max(120).optional(),
});

type TableLinkValues = z.infer<typeof tableLinkSchema>;

function SettingRow({
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={`flex items-start gap-3 px-4 py-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}
    >
      <Checkbox checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="block text-xs text-ink-muted">{description}</span>
      </span>
    </label>
  );
}

export function ChannelsPage() {
  const queryClient = useQueryClient();
  const session = useAuthStore((s) => s.session);
  const [kind, setKind] = useState<"PAYMENT" | "TABLE">("PAYMENT");
  const [paymentModal, setPaymentModal] = useState(false);
  const [tableModal, setTableModal] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const slug = session?.business.slug ?? "";
  const origin = window.location.origin;

  const settingsQuery = useQuery({
    queryKey: ["portal", "settings"],
    queryFn: () => api<SettingsResponse>("/portal/settings").then((r) => r.data),
  });

  const linksQuery = useQuery({
    queryKey: ["portal", "links", kind],
    queryFn: () => api<LinksResponse>(`/portal/links?kind=${kind}`).then((r) => r.data),
  });

  const bookingsQuery = useQuery({
    queryKey: ["bookings", "portal-picker"],
    queryFn: () => api<BookingsResponse>("/bookings?limit=100").then((r) => r.data),
  });

  const resourcesQuery = useQuery({
    queryKey: ["resources", "portal-picker"],
    queryFn: () => api<ResourcesResponse>("/resources?limit=200").then((r) => r.data),
  });

  const tables = useMemo(
    () => (resourcesQuery.data ?? []).filter((r) => r.type === "TABLE" && r.active),
    [resourcesQuery.data],
  );

  const saveSettings = useMutation({
    mutationFn: (input: Partial<PortalSettings>) =>
      api<SettingsResponse>("/portal/settings", { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: (res) => {
      queryClient.setQueryData(["portal", "settings"], res);
      queryClient.invalidateQueries({ queryKey: ["portal", "links"] });
    },
    onError: (error) => {
      if (error instanceof ApiError) setModalError(error.message);
    },
  });

  const createPaymentLink = useMutation({
    mutationFn: (values: PaymentLinkValues) =>
      api<{ data: PortalLink }>("/portal/links/payment", {
        method: "POST",
        body: JSON.stringify(values),
      }).then((r) => r.data),
    onSuccess: () => {
      setPaymentModal(false);
      queryClient.invalidateQueries({ queryKey: ["portal", "links"] });
    },
    onError: (error) => setModalError(error instanceof ApiError ? error.message : "Could not create link"),
  });

  const createTableLink = useMutation({
    mutationFn: (values: TableLinkValues) =>
      api<{ data: PortalLink }>("/portal/links/table", {
        method: "POST",
        body: JSON.stringify(values),
      }).then((r) => r.data),
    onSuccess: () => {
      setTableModal(false);
      queryClient.invalidateQueries({ queryKey: ["portal", "links"] });
    },
    onError: (error) => setModalError(error instanceof ApiError ? error.message : "Could not create link"),
  });

  const revokeLink = useMutation({
    mutationFn: (id: string) =>
      api<{ data: PortalLink }>(`/portal/links/${id}/revoke`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["portal", "links"] }),
    onError: (error) => setModalError(error instanceof ApiError ? error.message : "Could not revoke link"),
  });

  const copyUrl = async (link: PortalLink) => {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(link.id);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  };

  const paymentForm = useForm<PaymentLinkValues>({
    resolver: zodResolver(paymentLinkSchema),
    defaultValues: { amountType: "REMAINING" },
  });

  const tableForm = useForm<TableLinkValues>({ resolver: zodResolver(tableLinkSchema) });

  useEffect(() => {
    if (paymentModal) {
      paymentForm.reset({ amountType: "REMAINING", label: "" });
      setModalError(null);
    }
  }, [paymentModal, paymentForm]);

  useEffect(() => {
    if (tableModal) {
      tableForm.reset({ label: "" });
      setModalError(null);
    }
  }, [tableModal, tableForm]);

  const settings = settingsQuery.data;
  const links = linksQuery.data ?? [];
  const dueBookings = (bookingsQuery.data ?? []).filter(
    (b) => !["CANCELLED", "REJECTED", "COMPLETED"].includes(b.status),
  );

  if (settingsQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Channels</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Customer-facing booking, payment links and QR table ordering.
        </p>
      </header>

      {modalError && !paymentModal && !tableModal ? (
        <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
          {modalError}
        </div>
      ) : null}

      {/* Settings */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
          Public access
        </h2>
        <Card className="divide-y divide-border">
          <SettingRow
            title="Enable public portal"
            description="Allow customers to reach your booking page and links. Turning this off hides everything public."
            checked={settings?.publicEnabled ?? false}
            disabled={saveSettings.isPending}
            onChange={(checked) => saveSettings.mutate({ publicEnabled: checked })}
          />
          <SettingRow
            title="Online booking"
            description={`Share your booking page at ${origin}/b/${slug}`}
            checked={settings?.publicBookingEnabled ?? false}
            disabled={saveSettings.isPending}
            onChange={(checked) => saveSettings.mutate({ publicBookingEnabled: checked })}
          />
          <SettingRow
            title="QR ordering"
            description="Let guests scan a QR at their table to order from the menu."
            checked={settings?.qrOrderingEnabled ?? false}
            disabled={saveSettings.isPending}
            onChange={(checked) => saveSettings.mutate({ qrOrderingEnabled: checked })}
          />
        </Card>
      </section>

      {/* Links */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Payment links &amp; QR tables
          </h2>
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-md border border-border">
              <button
                type="button"
                onClick={() => setKind("PAYMENT")}
                className={`px-3 py-1.5 text-sm font-medium ${
                  kind === "PAYMENT" ? "bg-primary text-white" : "bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                Payments
              </button>
              <button
                type="button"
                onClick={() => setKind("TABLE")}
                className={`px-3 py-1.5 text-sm font-medium ${
                  kind === "TABLE" ? "bg-primary text-white" : "bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                Tables
              </button>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setKind("PAYMENT");
                setPaymentModal(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              New payment link
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setKind("TABLE");
                setTableModal(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              New QR table
            </Button>
          </div>
        </div>

        <Card className="divide-y divide-border">
          {linksQuery.isLoading ? (
            <p className="p-6 text-center text-sm text-ink-faint">Loading links…</p>
          ) : null}
          {linksQuery.isError ? (
            <div className="p-6 text-center text-sm text-danger">
              Couldn't load links.{" "}
              <button
                type="button"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                onClick={() => linksQuery.refetch()}
              >
                <RefreshCw className="h-3 w-3" aria-hidden />
                Retry
              </button>
            </div>
          ) : null}
          {links.length === 0 && !linksQuery.isLoading ? (
            <p className="p-6 text-center text-sm text-ink-faint">
              No {kind === "PAYMENT" ? "payment links" : "QR tables"} yet.
            </p>
          ) : null}
          {links.map((link) => (
            <div key={link.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                {kind === "PAYMENT" ? <Link2 className="h-4 w-4" aria-hidden /> : <QrCode className="h-4 w-4" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-ink">
                    {link.label ?? (link.booking?.bookingNumber ?? link.resource?.name ?? "Unnamed")}
                  </p>
                  <Badge tone={statusTone[link.status] ?? "neutral"}>{link.status}</Badge>
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-muted">
                  {link.booking
                    ? `${link.booking.bookingNumber}${link.amountType ? ` · ${link.amountType.toLowerCase()}` : ""}`
                    : link.resource
                      ? `${link.resource.name} (${link.resource.type.toLowerCase()})`
                      : ""}
                  {" · "}
                  created {formatRelativeTime(link.createdAt)}
                </p>
              </div>
              <a
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                Open
              </a>
              <Button variant="ghost" size="sm" onClick={() => copyUrl(link)}>
                {copied === link.id ? <Check className="h-4 w-4 text-success" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copied === link.id ? "Copied" : "Copy"}
              </Button>
              {link.status === "ACTIVE" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={revokeLink.isPending}
                  onClick={() => revokeLink.mutate(link.id)}
                >
                  <Trash2 className="h-4 w-4 text-danger" aria-hidden />
                </Button>
              ) : null}
            </div>
          ))}
        </Card>
      </section>

      {/* Create payment link modal */}
      <Modal open={paymentModal} onClose={() => setPaymentModal(false)} title="New payment link">
        <form
          onSubmit={paymentForm.handleSubmit((values) => createPaymentLink.mutate(values))}
          className="space-y-4"
          noValidate
        >
          {modalError ? (
            <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
              {modalError}
            </div>
          ) : null}
          <Field
            label="Booking"
            htmlFor="pl-booking"
            error={paymentForm.formState.errors.bookingId?.message}
            required
          >
            <Select id="pl-booking" {...paymentForm.register("bookingId")}>
              <option value="">Select a booking…</option>
              {dueBookings.map((booking) => (
                <option key={booking.id} value={booking.id}>
                  {booking.bookingNumber} · {booking.status} ·{" "}
                  {formatMoney(booking.remainingAmount, session?.business.currency ?? "INR")} due
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Charge"
            htmlFor="pl-amount"
            error={paymentForm.formState.errors.amountType?.message}
            required
          >
            <Select id="pl-amount" {...paymentForm.register("amountType")}>
              <option value="REMAINING">Remaining balance</option>
              <option value="DEPOSIT">Deposit amount</option>
              <option value="TOTAL">Full total</option>
            </Select>
          </Field>
          <Field label="Label" htmlFor="pl-label" error={paymentForm.formState.errors.label?.message}>
            <Input id="pl-label" placeholder="e.g. Advance for wedding" {...paymentForm.register("label")} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setPaymentModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createPaymentLink.isPending}>
              {createPaymentLink.isPending ? "Creating…" : "Create link"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create table link modal */}
      <Modal open={tableModal} onClose={() => setTableModal(false)} title="New QR table link">
        <form
          onSubmit={tableForm.handleSubmit((values) => createTableLink.mutate(values))}
          className="space-y-4"
          noValidate
        >
          {modalError ? (
            <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
              {modalError}
            </div>
          ) : null}
          <Field
            label="Table"
            htmlFor="tl-resource"
            error={tableForm.formState.errors.resourceId?.message}
            required
          >
            <Select id="tl-resource" {...tableForm.register("resourceId")}>
              <option value="">Select a table…</option>
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name} · {table.status}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Label" htmlFor="tl-label" error={tableForm.formState.errors.label?.message}>
            <Input id="tl-label" placeholder="e.g. Table 4 QR" {...tableForm.register("label")} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setTableModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createTableLink.isPending}>
              {createTableLink.isPending ? "Creating…" : "Create link"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
