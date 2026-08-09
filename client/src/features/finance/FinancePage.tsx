import { useState } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router";
import {
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  Landmark,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import type { PaymentRecord } from "@pahuna/shared";
import { PAYMENT_KINDS, PAYMENT_METHODS, PAYMENT_RECORD_STATUSES } from "@pahuna/shared";
import { ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { formatMoney } from "../../lib/utils";
import { useBookings } from "../bookings/useBookings";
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
  useCreateInvoice,
  useDeleteInvoice,
  useFinanceSummary,
  useInvoiceStatus,
  useInvoices,
  usePayments,
  useRecordPayment,
  useRefundPayment,
} from "./useFinance";

type Tab = "overview" | "payments" | "invoices";

const paymentTone: Record<string, BadgeTone> = {
  PENDING: "warning",
  SUCCESS: "success",
  FAILED: "danger",
  REFUNDED: "neutral",
};

const invoiceTone: Record<string, BadgeTone> = {
  DRAFT: "neutral",
  ISSUED: "info",
  PARTIALLY_PAID: "warning",
  PAID: "success",
  OVERDUE: "danger",
  CANCELLED: "neutral",
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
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

interface BookingPickerProps {
  value: string;
  onChange: (id: string) => void;
  label: string;
  currency: string;
  required?: boolean;
}

function BookingPicker({ value, onChange, label, currency, required }: BookingPickerProps) {
  const [search, setSearch] = useState("");
  const bookingsQuery = useBookings({ search: search.trim() || undefined, limit: 100 });

  return (
    <Field label={label} htmlFor={`${label}-booking`} required={required}>
      <div className="space-y-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by number, guest…"
            className="pl-9"
            aria-label="Search bookings"
          />
        </div>
        <Select
          id={`${label}-booking`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-40"
        >
          <option value="">Select a booking…</option>
          {bookingsQuery.data?.map((booking) => (
            <option key={booking.id} value={booking.id}>
              {booking.bookingNumber} · {booking.customer?.name ?? "Walk-in"} ·{" "}
              {formatMoney(booking.totalAmount, currency)} ·{" "}
              {booking.paymentStatus.toLowerCase().replace(/_/g, " ")}
            </option>
          ))}
        </Select>
        {bookingsQuery.isLoading ? (
          <p className="text-xs text-ink-faint">Loading bookings…</p>
        ) : bookingsQuery.data?.length === 0 ? (
          <p className="text-xs text-ink-faint">No bookings found.</p>
        ) : null}
      </div>
    </Field>
  );
}

export function FinancePage() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("tab") as Tab) ?? "overview";

  const canView = can("payments:view");
  const canManageInvoices = can("invoices:manage");

  if (!canView) return null;

  const tabs: [Tab, string, typeof Wallet][] = [["overview", "Overview", Landmark], ["payments", "Payments", Wallet]];
  if (canManageInvoices) tabs.push(["invoices", "Invoices", ReceiptText]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Finance</h1>
        <p className="mt-1 text-sm text-ink-muted">Payments, refunds and invoices.</p>
      </div>

      <div className="flex gap-1 rounded-md border border-border bg-surface p-1" role="tablist" aria-label="Finance sections">
        {tabs.map(([key, label, Icon]) => (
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

      {tab === "overview" ? <OverviewTab currency={currency} /> : null}
      {tab === "payments" ? <PaymentsTab currency={currency} /> : null}
      {tab === "invoices" ? <InvoicesTab currency={currency} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- Overview

function OverviewTab({ currency }: { currency: string }) {
  const summaryQuery = useFinanceSummary();

  if (summaryQuery.isLoading) return <PageLoader />;

  const cards = [
    { label: "Collected", value: summaryQuery.data?.collected ?? 0, icon: ArrowDownLeft, hint: "All successful payments" },
    { label: "Today", value: summaryQuery.data?.todayCollected ?? 0, icon: Wallet, hint: "Collected today" },
    { label: "Outstanding", value: summaryQuery.data?.outstanding ?? 0, icon: ArrowUpRight, hint: "Unpaid on bookings & orders" },
    { label: "Deposits", value: summaryQuery.data?.deposits ?? 0, icon: Landmark, hint: "Collected booking deposits" },
    { label: "Refunded", value: summaryQuery.data?.refunded ?? 0, icon: RotateCcw, hint: "Refunded to customers" },
  ];

  return (
    <div className="space-y-4">
      {summaryQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load finance summary.</Card>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {cards.map(({ label, value, icon: Icon, hint }) => (
            <Card key={label} className="p-4">
              <div className="flex items-center gap-2">
                <Icon className="h-4 w-4 text-primary" aria-hidden />
                <p className="text-sm font-medium text-ink-muted">{label}</p>
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">
                {formatMoney(value, currency)}
              </p>
              <p className="mt-1 text-xs text-ink-faint">{hint}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Payments

function PaymentsTab({ currency }: { currency: string }) {
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [method, setMethod] = useState("");
  const [status, setStatus] = useState("");
  const [recordOpen, setRecordOpen] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [refunding, setRefunding] = useState<PaymentRecord | null>(null);
  const [refundError, setRefundError] = useState<string | null>(null);

  const paymentsQuery = usePayments({
    search: search || undefined,
    kind: kind || undefined,
    method: method || undefined,
    status: status || undefined,
    limit: 100,
  });

  const recordPayment = useRecordPayment();
  const refundPayment = useRefundPayment();

  const canRecord = can("payments:record");
  const canRefund = can("payments:refund");

  const recordForm = useForm<{
    bookingId: string;
    amount: string;
    method: string;
    reference: string;
    note: string;
  }>({
    defaultValues: { bookingId: "", amount: "", method: "CASH", reference: "", note: "" },
  });

  const refundForm = useForm<{ reason: string }>({ defaultValues: { reason: "" } });

  const openRecord = () => {
    recordForm.reset({ bookingId: "", amount: "", method: "CASH", reference: "", note: "" });
    setRecordError(null);
    setRecordOpen(true);
  };

  const submitRecord = (values: {
    bookingId: string;
    amount: string;
    method: string;
    reference: string;
    note: string;
  }) => {
    setRecordError(null);
    if (!values.bookingId) {
      setRecordError("Select a booking");
      return;
    }
    if (!values.amount || Number(values.amount) <= 0) {
      setRecordError("Enter an amount greater than zero");
      return;
    }
    recordPayment.mutate(
      {
        bookingId: values.bookingId,
        amount: Number(values.amount),
        method: values.method as (typeof PAYMENT_METHODS)[number],
        reference: values.reference.trim() || null,
        note: values.note.trim() || null,
      },
      {
        onSuccess: () => setRecordOpen(false),
        onError: (error) =>
          setRecordError(
            error instanceof ApiError && error.code === "OVERPAY"
              ? "Payment exceeds the remaining balance for this booking."
              : error instanceof ApiError
                ? error.message
                : "Could not record payment",
          ),
      },
    );
  };

  const submitRefund = (values: { reason: string }) => {
    if (!refunding) return;
    setRefundError(null);
    refundPayment.mutate(
      { id: refunding.id, input: { reason: values.reason.trim() || null } },
      {
        onSuccess: () => {
          setRefunding(null);
          refundForm.reset({ reason: "" });
        },
        onError: (error) =>
          setRefundError(error instanceof ApiError ? error.message : "Could not refund payment"),
      },
    );
  };

  if (paymentsQuery.isLoading) return <PageLoader />;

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
            placeholder="Search by reference, booking, customer…"
            className="pl-9"
            aria-label="Search payments"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Select value={kind} onChange={(event) => setKind(event.target.value)} aria-label="Filter by source">
            <option value="">All sources</option>
            {PAYMENT_KINDS.map((value) => (
              <option key={value} value={value}>
                {value.toLowerCase()}
              </option>
            ))}
          </Select>
          <Select value={method} onChange={(event) => setMethod(event.target.value)} aria-label="Filter by method">
            <option value="">All methods</option>
            {PAYMENT_METHODS.map((value) => (
              <option key={value} value={value}>
                {value.toLowerCase().replace(/_/g, " ")}
              </option>
            ))}
          </Select>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {PAYMENT_RECORD_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.toLowerCase()}
              </option>
            ))}
          </Select>
          {canRecord ? (
            <Button onClick={openRecord}>
              <Plus className="h-4 w-4" aria-hidden />
              Record payment
            </Button>
          ) : null}
        </div>
      </div>

      {paymentsQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load payments.</Card>
      ) : paymentsQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No payments yet.</Card>
      ) : (
        <div className="space-y-3">
          {paymentsQuery.data?.map((payment) => (
            <Card key={payment.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={payment.kind === "BOOKING" ? "info" : "neutral"}>{payment.kind.toLowerCase()}</Badge>
                  <Badge tone={paymentTone[payment.status] ?? "neutral"}>{payment.status.toLowerCase()}</Badge>
                  <span className="text-xs text-ink-muted">{payment.method.toLowerCase().replace(/_/g, " ")}</span>
                </div>
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatMoney(payment.amount, currency)}
                </span>
              </div>
              <p className="mt-2 text-base font-medium text-ink">
                {payment.booking?.bookingNumber ?? payment.order?.orderNumber ?? "—"}
                {payment.customer ? (
                  <span className="ml-2 text-sm font-normal text-ink-muted">· {payment.customer.name}</span>
                ) : null}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
                {payment.reference ? <span>Ref: {payment.reference}</span> : null}
                <span>Received {formatDate(payment.receivedAt)}</span>
                <span>by {payment.receiver.name}</span>
              </p>
              {canRefund && payment.status === "SUCCESS" ? (
                <div className="mt-3 flex gap-2 border-t border-border pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      refundForm.reset({ reason: "" });
                      setRefundError(null);
                      setRefunding(payment);
                    }}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                    Refund
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {/* Record payment */}
      <Modal open={recordOpen} onClose={() => setRecordOpen(false)} title="Record payment">
        <form onSubmit={recordForm.handleSubmit(submitRecord)} className="space-y-4" noValidate>
          <ErrorBanner message={recordError} />
          <BookingPicker
            label="Booking"
            required
            currency={currency}
            value={recordForm.watch("bookingId")}
            onChange={(id) => recordForm.setValue("bookingId", id)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount" htmlFor="payment-amount" required>
              <Input id="payment-amount" type="number" min={1} placeholder="0" {...recordForm.register("amount")} />
            </Field>
            <Field label="Method" htmlFor="payment-method" required>
              <Select id="payment-method" {...recordForm.register("method")}>
                {PAYMENT_METHODS.map((value) => (
                  <option key={value} value={value}>
                    {value.toLowerCase().replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Reference" htmlFor="payment-reference" hint="Receipt no., UTR, card last 4…">
            <Input id="payment-reference" placeholder="e.g. UPI/1234" {...recordForm.register("reference")} />
          </Field>
          <Field label="Note" htmlFor="payment-note">
            <Textarea id="payment-note" rows={2} {...recordForm.register("note")} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setRecordOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={recordPayment.isPending}>
              {recordPayment.isPending ? "Recording…" : "Record payment"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Refund payment */}
      <Modal open={refunding !== null} onClose={() => setRefunding(null)} title="Refund payment">
        {refunding ? (
          <form onSubmit={refundForm.handleSubmit(submitRefund)} className="space-y-4" noValidate>
            <ErrorBanner message={refundError} />
            <div className="rounded-md bg-surface-muted px-3 py-2 text-sm">
              <p className="font-medium text-ink">
                {formatMoney(refunding.amount, currency)} ·{" "}
                {refunding.booking?.bookingNumber ?? refunding.order?.orderNumber}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">Refund this payment to the customer?</p>
            </div>
            <Field label="Reason" htmlFor="refund-reason">
              <Textarea id="refund-reason" rows={2} placeholder="Why is this being refunded?" {...refundForm.register("reason")} />
            </Field>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setRefunding(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={refundPayment.isPending}>
                {refundPayment.isPending ? "Refunding…" : "Confirm refund"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- Invoices

function InvoicesTab({ currency }: { currency: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const invoicesQuery = useInvoices({ search: search || undefined, status: status || undefined, limit: 100 });

  const createInvoice = useCreateInvoice();
  const invoiceStatus = useInvoiceStatus();
  const deleteInvoice = useDeleteInvoice();

  const createForm = useForm<{ bookingId: string; dueDays: string }>({
    defaultValues: { bookingId: "", dueDays: "15" },
  });

  const openCreate = () => {
    createForm.reset({ bookingId: "", dueDays: "15" });
    setCreateError(null);
    setCreateOpen(true);
  };

  const submitCreate = (values: { bookingId: string; dueDays: string }) => {
    setCreateError(null);
    if (!values.bookingId) {
      setCreateError("Select a booking");
      return;
    }
    createInvoice.mutate(
      { bookingId: values.bookingId, dueDays: values.dueDays ? Number(values.dueDays) : 15 },
      {
        onSuccess: () => setCreateOpen(false),
        onError: (error) =>
          setCreateError(
            error instanceof ApiError && error.code === "INVOICE_EXISTS"
              ? "An invoice already exists for this booking."
              : error instanceof ApiError
                ? error.message
                : "Could not create invoice",
          ),
      },
    );
  };

  if (invoicesQuery.isLoading) return <PageLoader />;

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
            placeholder="Search by number, booking, customer…"
            className="pl-9"
            aria-label="Search invoices"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"].map((value) => (
              <option key={value} value={value}>
                {value.toLowerCase().replace(/_/g, " ")}
              </option>
            ))}
          </Select>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            New invoice
          </Button>
        </div>
      </div>

      {invoicesQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load invoices.</Card>
      ) : invoicesQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No invoices yet.</Card>
      ) : (
        <div className="space-y-3">
          {invoicesQuery.data?.map((invoice) => (
            <Card key={invoice.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" aria-hidden />
                  <span className="text-sm font-semibold tabular-nums text-ink">{invoice.invoiceNumber}</span>
                  <Badge tone={invoiceTone[invoice.status] ?? "neutral"}>
                    {invoice.status.toLowerCase().replace(/_/g, " ")}
                  </Badge>
                </div>
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatMoney(invoice.amount, currency)}
                </span>
              </div>
              <p className="mt-2 text-base font-medium text-ink">
                {invoice.booking?.bookingNumber ?? "—"}
                {invoice.customer ? (
                  <span className="ml-2 text-sm font-normal text-ink-muted">· {invoice.customer.name}</span>
                ) : null}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
                <span>
                  Paid {formatMoney(invoice.paidAmount, currency)} of {formatMoney(invoice.amount, currency)}
                </span>
                <span>Issued {formatDate(invoice.issuedAt)}</span>
                {invoice.dueAt ? <span>Due {formatDate(invoice.dueAt)}</span> : null}
              </p>
              {invoice.status !== "CANCELLED" && invoice.status !== "PAID" ? (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                  {invoice.status === "DRAFT" ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() =>
                        invoiceStatus.mutate(
                          { id: invoice.id, input: { status: "ISSUED" } },
                          { onError: (error) => window.alert(error instanceof ApiError ? error.message : "Could not issue invoice") },
                        )
                      }
                    >
                      Issue
                    </Button>
                  ) : null}
                  {invoice.status !== "OVERDUE" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (window.confirm(`Cancel invoice ${invoice.invoiceNumber}?`)) {
                          invoiceStatus.mutate(
                            { id: invoice.id, input: { status: "CANCELLED" } },
                            { onError: (error) => window.alert(error instanceof ApiError ? error.message : "Could not cancel invoice") },
                          );
                        }
                      }}
                    >
                      Cancel
                    </Button>
                  ) : null}
                  {invoice.status === "DRAFT" ? (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        if (window.confirm(`Delete draft invoice ${invoice.invoiceNumber}?`)) {
                          deleteInvoice.mutate(invoice.id);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {/* New invoice */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New invoice">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4" noValidate>
          <ErrorBanner message={createError} />
          <BookingPicker
            label="Booking"
            required
            currency={currency}
            value={createForm.watch("bookingId")}
            onChange={(id) => createForm.setValue("bookingId", id)}
          />
          <Field label="Due in (days)" htmlFor="invoice-dueDays" hint="Payment window after issuing">
            <Input id="invoice-dueDays" type="number" min={1} max={365} {...createForm.register("dueDays")} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createInvoice.isPending}>
              {createInvoice.isPending ? "Creating…" : "Create invoice"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
