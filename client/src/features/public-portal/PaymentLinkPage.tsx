import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useParams } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, CheckCircle2, CreditCard } from "lucide-react";
import type { PortalPaymentLinkView, PortalPaymentResult } from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { formatMoney } from "../../lib/utils";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { PageLoader } from "../../components/ui/Spinner";
import { Select } from "../../components/ui/Select";

interface ResolveResponse {
  data: PortalPaymentLinkView;
}

const PAYMENT_METHODS = ["UPI", "CARD", "BANK_TRANSFER", "CASH", "CHEQUE", "OTHER"];

const payFormSchema = z.object({
  method: z.enum(["UPI", "CARD", "BANK_TRANSFER", "CASH", "CHEQUE", "OTHER"]),
  reference: z.string().trim().max(120).optional(),
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
});

type PayFormValues = z.infer<typeof payFormSchema>;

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

export function PaymentLinkPage() {
  const { token = "" } = useParams();
  const [result, setResult] = useState<PortalPaymentResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const linkQuery = useQuery({
    queryKey: ["public-payment-link", token],
    queryFn: () => api<ResolveResponse>(`/public/links/${token}`).then((r) => r.data),
    retry: false,
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PayFormValues>({
    resolver: zodResolver(payFormSchema),
    defaultValues: { method: "UPI" },
  });

  const pay = useMutation({
    mutationFn: (values: PayFormValues) =>
      api<{ data: PortalPaymentResult }>(`/public/links/${token}/pay`, {
        method: "POST",
        body: JSON.stringify({
          method: values.method,
          reference: values.reference || undefined,
          name: values.name || undefined,
          phone: values.phone || undefined,
        }),
      }).then((r) => r.data),
    onSuccess: setResult,
    onError: (err) => setError(err instanceof ApiError ? err.message : "Payment could not be completed"),
  });

  if (linkQuery.isLoading) return <PageLoader />;

  if (linkQuery.isError) {
    const err = linkQuery.error;
    const is410 = err instanceof ApiError && err.status === 410;
    return (
      <Card className="p-8 text-center">
        <CreditCard className="mx-auto h-10 w-10 text-ink-faint" aria-hidden />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">
          {is410 ? "This payment link is no longer active" : "Payment link not found"}
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          {err instanceof ApiError ? err.message : "Please contact the business for a fresh link."}
        </p>
      </Card>
    );
  }

  const link = linkQuery.data!;

  // ---------- success ----------
  if (result) {
    return (
      <Card className="p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">Payment successful</h1>
        <p className="mt-1 text-sm text-ink-muted">{link.business.name}</p>
        <div className="mx-auto mt-4 w-fit rounded-md bg-surface-muted px-4 py-2">
          <span className="text-xs uppercase tracking-wide text-ink-muted">Amount paid</span>
          <p className="text-lg font-semibold text-ink">{formatMoney(result.amount, link.currency)}</p>
        </div>
        <dl className="mx-auto mt-5 max-w-sm space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Booking</dt>
            <dd className="font-medium">{result.bookingNumber}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Method</dt>
            <dd className="font-medium">{result.method}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Booking status</dt>
            <dd className="font-medium">{result.paymentStatus}</dd>
          </div>
        </dl>
      </Card>
    );
  }

  const booking = link.booking;

  // ---------- pay form ----------
  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
          <Building2 className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight">{link.business.name}</h1>
          <p className="truncate text-sm text-ink-muted">Booking {booking.bookingNumber}</p>
        </div>
      </header>

      <Card className="divide-y divide-border">
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <p className="text-sm text-ink-muted">{link.label ?? "Amount due"}</p>
            <p className="text-2xl font-semibold tracking-tight text-ink">
              {formatMoney(link.amount, link.currency)}
            </p>
          </div>
          <p className="text-xs text-ink-faint">Balance {formatMoney(booking.remainingAmount, link.currency)}</p>
        </div>
        <dl className="space-y-2 px-5 py-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">From</dt>
            <dd className="font-medium">{formatWhen(booking.startAt)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">To</dt>
            <dd className="font-medium">{formatWhen(booking.endAt)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Type</dt>
            <dd className="font-medium">{booking.type}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Total</dt>
            <dd className="font-medium">{formatMoney(booking.totalAmount, link.currency)}</dd>
          </div>
        </dl>
      </Card>

      {error ? (
        <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <Card className="p-5">
        <form onSubmit={handleSubmit((values) => pay.mutate(values))} className="space-y-4" noValidate>
          <Field label="Payment method" htmlFor="pay-method" error={errors.method?.message} required>
            <Select id="pay-method" {...register("method")}>
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {method.replace(/_/g, " ")}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Name" htmlFor="pay-name" error={errors.name?.message}>
            <Input id="pay-name" autoComplete="name" placeholder="Full name" {...register("name")} />
          </Field>
          <Field label="Phone" htmlFor="pay-phone" error={errors.phone?.message}>
            <Input id="pay-phone" autoComplete="tel" placeholder="+91 90000 00000" {...register("phone")} />
          </Field>
          <Field label="Reference" htmlFor="pay-reference" error={errors.reference?.message}>
            <Input id="pay-reference" placeholder="Transaction ID (optional)" {...register("reference")} />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting || link.amount <= 0}>
            {isSubmitting ? "Processing…" : `Pay ${formatMoney(link.amount, link.currency)}`}
          </Button>
          <p className="text-center text-xs text-ink-faint">
            This is a demo checkout. No real money changes hands.
          </p>
        </form>
      </Card>
    </div>
  );
}
