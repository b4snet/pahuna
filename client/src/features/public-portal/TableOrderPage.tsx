import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useParams } from "react-router";
import { z } from "zod";
import { CheckCircle2, Minus, Plus, ShoppingBag, UtensilsCrossed } from "lucide-react";
import type { PortalOrderResult, PortalTableMenu } from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { formatMoney } from "../../lib/utils";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { PageLoader } from "../../components/ui/Spinner";

interface MenuResponse {
  data: PortalTableMenu;
}

const orderFormSchema = z.object({
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
});

type OrderFormValues = z.infer<typeof orderFormSchema>;

export function TableOrderPage() {
  const { token = "" } = useParams();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [result, setResult] = useState<PortalOrderResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const menuQuery = useQuery({
    queryKey: ["public-table-menu", token],
    queryFn: () => api<MenuResponse>(`/public/table/${token}`).then((r) => r.data),
    retry: false,
  });

  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<OrderFormValues>();

  const add = (id: string, delta: number) =>
    setCart((current) => {
      const next = { ...current, [id]: (current[id] ?? 0) + delta };
      if (next[id] <= 0) delete next[id];
      return next;
    });

  const subtotal = useMemo(() => {
    if (!menuQuery.data) return 0;
    return menuQuery.data.categories.reduce((sum, category) => {
      return (
        sum +
        category.items.reduce((itemSum, item) => itemSum + (cart[item.id] ?? 0) * item.price, 0)
      );
    }, 0);
  }, [menuQuery.data, cart]);

  const placeOrder = useMutation({
    mutationFn: async (values: OrderFormValues) => {
      const items = Object.entries(cart).map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
      const res = await api<{ data: PortalOrderResult }>(`/public/table/${token}/orders`, {
        method: "POST",
        body: JSON.stringify({
          items,
          customer: {
            name: values.name || undefined,
            phone: values.phone || undefined,
          },
        }),
      });
      return res.data;
    },
    onSuccess: (data) => {
      setResult(data);
      setCart({});
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Order could not be placed"),
  });

  if (menuQuery.isLoading) return <PageLoader />;

  if (menuQuery.isError) {
    const err = menuQuery.error;
    const is410 = err instanceof ApiError && err.status === 410;
    const isDisabled = err instanceof ApiError && err.status === 409;
    return (
      <Card className="p-8 text-center">
        <UtensilsCrossed className="mx-auto h-10 w-10 text-ink-faint" aria-hidden />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">
          {isDisabled ? "Ordering is currently paused" : is410 ? "This table link is no longer active" : "Table not found"}
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          {err instanceof ApiError ? err.message : "Please ask staff for assistance."}
        </p>
      </Card>
    );
  }

  const menu = menuQuery.data!;

  // ---------- confirmation ----------
  if (result) {
    return (
      <Card className="p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden />
        <h1 className="mt-3 text-xl font-semibold tracking-tight">Order placed</h1>
        <p className="mt-1 text-sm text-ink-muted">Thank you! The kitchen has your order.</p>
        <div className="mx-auto mt-4 w-fit rounded-md bg-surface-muted px-4 py-2">
          <span className="text-xs uppercase tracking-wide text-ink-muted">Order number</span>
          <p className="text-lg font-semibold text-ink">{result.orderNumber}</p>
        </div>
        <dl className="mx-auto mt-5 max-w-sm space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Total</dt>
            <dd className="font-semibold">{formatMoney(result.total, menu.business.currency)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Status</dt>
            <dd className="font-medium">{result.status}</dd>
          </div>
        </dl>
        <Button variant="secondary" className="mt-6" onClick={() => setResult(null)}>
          Order more
        </Button>
      </Card>
    );
  }

  const cartCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0);

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
          <UtensilsCrossed className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight">{menu.business.name}</h1>
          <p className="truncate text-sm text-ink-muted">
            {menu.branch.name ? `${menu.branch.name} · ` : ""}
            {menu.table.name}
          </p>
        </div>
      </header>

      {error ? (
        <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <div className="space-y-6">
        {menu.categories.map((category) => (
          <section key={category.id} className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">{category.name}</h2>
            <Card className="divide-y divide-border">
              {category.items.length === 0 ? (
                <p className="p-4 text-center text-sm text-ink-faint">Nothing here yet.</p>
              ) : null}
              {category.items.map((item) => (
                <div key={item.id} className="flex items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{item.name}</p>
                    {item.description ? (
                      <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{item.description}</p>
                    ) : null}
                    <p className="mt-1 text-sm font-semibold text-ink">
                      {formatMoney(item.price, menu.business.currency)}
                    </p>
                  </div>
                  {!item.available ? (
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs text-ink-muted">Unavailable</span>
                  ) : (cart[item.id] ?? 0) === 0 ? (
                    <Button size="sm" variant="secondary" onClick={() => add(item.id, 1)}>
                      Add
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="ghost" aria-label="Decrease" onClick={() => add(item.id, -1)}>
                        <Minus className="h-4 w-4" aria-hidden />
                      </Button>
                      <span className="w-5 text-center text-sm font-semibold">{cart[item.id]}</span>
                      <Button size="sm" variant="ghost" aria-label="Increase" onClick={() => add(item.id, 1)}>
                        <Plus className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </Card>
          </section>
        ))}
      </div>

      {cartCount > 0 ? (
        <Card className="p-5">
          <form onSubmit={handleSubmit((values) => placeOrder.mutate(values))} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Your name" htmlFor="order-name">
                <Input id="order-name" autoComplete="name" placeholder="Full name" {...register("name")} />
              </Field>
              <Field label="Phone" htmlFor="order-phone">
                <Input id="order-phone" autoComplete="tel" placeholder="+91 90000 00000" {...register("phone")} />
              </Field>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
              <div>
                <p className="text-sm text-ink-muted">{cartCount} {cartCount === 1 ? "item" : "items"}</p>
                <p className="text-lg font-semibold tracking-tight">
                  {formatMoney(subtotal, menu.business.currency)}
                </p>
              </div>
              <Button type="submit" size="lg" disabled={isSubmitting}>
                <ShoppingBag className="h-4 w-4" aria-hidden />
                {isSubmitting ? "Placing…" : "Place order"}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
