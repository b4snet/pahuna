import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, Trash2 } from "lucide-react";
import {
  ORDER_ITEM_STATUSES,
  ORDER_STATUSES,
  ORDER_TYPES,
  PAYMENT_METHODS,
  type BusinessDetails,
  type MenuItem,
  type Order,
  type Payment,
} from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { cn, formatMoney } from "../../lib/utils";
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
import { useCustomers } from "../customers/useCustomers";
import { useMenuItems } from "../menu/useMenu";
import { useResources } from "../resources/useResources";
import {
  useCreateOrder,
  useDeleteOrder,
  useOrders,
  useRecordPayment,
  useSetOrderItemStatus,
  useSetOrderStatus,
} from "./useOrders";

interface BusinessResponse {
  data: BusinessDetails;
}

const statusTone: Record<string, BadgeTone> = {
  OPEN: "warning",
  PREPARING: "info",
  READY: "info",
  SERVED: "success",
  COMPLETED: "neutral",
  CANCELLED: "danger",
};

const itemStatusTone: Record<string, BadgeTone> = {
  PENDING: "neutral",
  PREPARING: "info",
  READY: "warning",
  SERVED: "success",
  CANCELLED: "danger",
};

const typeTone: Record<string, BadgeTone> = {
  DINE_IN: "info",
  TAKEAWAY: "warning",
  DELIVERY: "neutral",
};

const payTone: Record<string, BadgeTone> = {
  UNPAID: "danger",
  PARTIAL: "warning",
  PAID: "success",
  REFUNDED: "neutral",
};

interface DraftItem {
  menuItemId: string | null;
  name: string;
  quantity: string;
  unitPrice: string;
  notes: string;
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="whitespace-pre-line rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
      {message}
    </div>
  );
}

function conflictMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Could not save order";
  if (error.code === "TABLE_OCCUPIED") {
    const orderNumber = (error.details as { orderNumber?: string } | undefined)?.orderNumber;
    return `Table already has an open order${orderNumber ? ` (${orderNumber})` : ""}.`;
  }
  return error.message;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function OrdersPage() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const branchId = session?.branch?.id ?? "";

  const canCreate = can("orders:create");
  const canUpdate = can("orders:update");
  const canComplete = can("orders:complete");
  const canCancel = can("orders:cancel");
  const canPay = can("payments:record");

  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [viewing, setViewing] = useState<Order | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const ordersQuery = useOrders({ status: statusFilter || undefined, search: debounced, limit: 100 });

  // ------------------------------------------------------------------ new order draft
  const [draft, setDraft] = useState({
    type: "DINE_IN" as (typeof ORDER_TYPES)[number],
    resourceId: "",
    customerId: "",
    note: "",
    discount: "0",
  });
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const businessQuery = useQuery({
    queryKey: ["business"],
    queryFn: () => api<BusinessResponse>("/business").then((r) => r.data),
  });
  const menuQuery = useMenuItems({});
  const resourcesQuery = useResources({ type: "TABLE" });
  const customersQuery = useCustomers("");

  const createOrder = useCreateOrder();
  const setStatus = useSetOrderStatus();
  const setItemStatus = useSetOrderItemStatus();
  const recordPayment = useRecordPayment();
  const deleteOrder = useDeleteOrder();

  const tables = useMemo(
    () => (resourcesQuery.data ?? []).filter((r) => r.active),
    [resourcesQuery.data],
  );
  const availableMenuItems = useMemo(
    () => (menuQuery.data ?? []).filter((item) => item.available),
    [menuQuery.data],
  );
  const addedMenuIds = useMemo(() => new Set(draftItems.map((item) => item.menuItemId).filter(Boolean)), [draftItems]);
  const addableMenuItems = availableMenuItems.filter((item) => !addedMenuIds.has(item.id));

  const draftSubtotal = draftItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    0,
  );
  const draftDiscount = Math.min(Math.max(Number(draft.discount) || 0, 0), draftSubtotal);
  const draftTotal = draftSubtotal - draftDiscount;

  const branches = businessQuery.data?.branches ?? [];

  const openCreate = () => {
    setDraft({ type: "DINE_IN", resourceId: "", customerId: "", note: "", discount: "0" });
    setDraftItems([]);
    setFormError(null);
    setCreateOpen(true);
  };

  const addDraftItem = (menuItem: MenuItem) => {
    setDraftItems((rows) => [
      ...rows,
      { menuItemId: menuItem.id, name: menuItem.name, quantity: "1", unitPrice: String(menuItem.price), notes: "" },
    ]);
  };

  const updateDraftItem = (index: number, patch: Partial<DraftItem>) => {
    setDraftItems((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const removeDraftItem = (index: number) => {
    setDraftItems((rows) => rows.filter((_, i) => i !== index));
  };

  const submitCreate = () => {
    setFormError(null);
    if (draftItems.length === 0) {
      setFormError("Add at least one item");
      return;
    }
    createOrder.mutate(
      {
        type: draft.type,
        branchId: draft.type === "DINE_IN" ? branchId || branches[0]?.id : branchId || branches[0]?.id,
        resourceId: draft.type === "DINE_IN" && draft.resourceId ? draft.resourceId : null,
        customerId: draft.customerId || null,
        discount: draftDiscount,
        note: draft.note || null,
        items: draftItems.map((item) => ({
          menuItemId: item.menuItemId,
          name: item.name,
          quantity: Number(item.quantity) || 1,
          unitPrice: Number(item.unitPrice) || 0,
          notes: item.notes || null,
        })),
      },
      {
        onSuccess: (order) => {
          setCreateOpen(false);
          setDraftItems([]);
          setViewing(order);
        },
        onError: (error) => setFormError(conflictMessage(error)),
      },
    );
  };

  // ------------------------------------------------------------------ actions
  const runStatus = (order: Order, status: string) => {
    setStatus.mutate({ id: order.id, input: { status: status as (typeof ORDER_STATUSES)[number] } });
  };

  const runItemStatus = (order: Order, itemId: string, status: string) => {
    setItemStatus.mutate({
      id: order.id,
      itemId,
      input: { status: status as (typeof ORDER_ITEM_STATUSES)[number] },
    });
  };

  const totalPaid = viewing ? viewing.payments.reduce((sum, p) => sum + p.amount, 0) : 0;
  const remaining = viewing ? Math.max(viewing.total - totalPaid, 0) : 0;

  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<(typeof PAYMENT_METHODS)[number]>("CASH");
  const [payError, setPayError] = useState<string | null>(null);

  const openDetail = (order: Order) => {
    setViewing(order);
    setPayAmount(String(order.total));
    setPayMethod("CASH");
    setPayError(null);
  };

  const submitPayment = () => {
    if (!viewing) return;
    setPayError(null);
    const amount = Number(payAmount);
    if (!amount || amount <= 0) {
      setPayError("Enter an amount");
      return;
    }
    if (amount > remaining) {
      setPayError(`Cannot record more than the outstanding ${formatMoney(remaining, currency)}`);
      return;
    }
    recordPayment.mutate(
      { id: viewing.id, input: { amount, method: payMethod } },
      {
        onSuccess: () => setPayAmount(String(remaining - amount)),
        onError: (error) => setPayError(error instanceof ApiError ? error.message : "Could not record payment"),
      },
    );
  };

  const orderActions = (order: Order) => {
    const buttons: { label: string; onClick: () => void; disabled?: boolean; tone?: "primary" | "secondary" | "danger" }[] = [];
    if (canUpdate && order.status === "OPEN") {
      buttons.push({ label: "Start preparing", onClick: () => runStatus(order, "PREPARING") });
    }
    if (canUpdate && order.status === "PREPARING") {
      buttons.push({ label: "Mark ready", onClick: () => runStatus(order, "READY") });
    }
    if (canUpdate && order.status === "READY") {
      buttons.push({ label: "Mark served", onClick: () => runStatus(order, "SERVED") });
    }
    if (canComplete && (order.status === "READY" || order.status === "SERVED")) {
      buttons.push({ label: "Complete order", onClick: () => runStatus(order, "COMPLETED"), tone: "primary" });
    }
    if (
      canCancel &&
      ["OPEN", "PREPARING", "READY", "SERVED"].includes(order.status)
    ) {
      buttons.push({ label: "Cancel order", onClick: () => runStatus(order, "CANCELLED"), tone: "danger" });
    }
    return buttons;
  };

  const itemActions = (item: Order["items"][number]) => {
    const actions: { label: string; status: string }[] = [];
    if (item.status === "PENDING") actions.push({ label: "Start", status: "PREPARING" });
    if (item.status === "PENDING" || item.status === "PREPARING") actions.push({ label: "Ready", status: "READY" });
    if (item.status === "READY") actions.push({ label: "Serve", status: "SERVED" });
    if (item.status === "PENDING" || item.status === "PREPARING") actions.push({ label: "Cancel", status: "CANCELLED" });
    return actions;
  };

  const tabs = ["", ...ORDER_STATUSES];

  if (ordersQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Dine-in, takeaway and delivery — from order to payment.
          </p>
        </div>
        {canCreate ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            New order
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Order statuses"
          className="flex gap-1 overflow-x-auto rounded-lg border border-border bg-surface p-1"
        >
          {tabs.map((status) => (
            <button
              key={status || "all"}
              role="tab"
              aria-selected={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={cn(
                "shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                statusFilter === status ? "bg-primary text-white" : "text-ink-muted hover:text-ink",
              )}
            >
              {status ? status.toLowerCase() : "All"}
            </button>
          ))}
        </div>
        <div className="relative lg:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search orders or customers…"
            className="pl-9"
            aria-label="Search orders"
          />
        </div>
      </div>

      {ordersQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load orders.</Card>
      ) : ordersQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">
          {canCreate ? "No orders yet — start a new one." : "No orders yet."}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {ordersQuery.data?.map((order) => (
            <Card key={order.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{order.orderNumber}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{formatDateTime(order.createdAt)}</p>
                </div>
                <Badge tone={statusTone[order.status] ?? "neutral"}>{order.status.toLowerCase()}</Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone={typeTone[order.type] ?? "neutral"}>{order.type.toLowerCase().replace(/_/g, " ")}</Badge>
                <Badge tone={payTone[order.paymentStatus] ?? "neutral"}>{order.paymentStatus.toLowerCase()}</Badge>
                {order.resource ? <Badge tone="neutral">{order.resource.name}</Badge> : null}
              </div>
              <p className="mt-2 text-sm text-ink-muted">
                {order.customer?.name ?? "Walk-in"}
                {order.items.length > 0 ? ` · ${order.items.length} item${order.items.length === 1 ? "" : "s"}` : ""}
              </p>
              <p className="mt-2 text-lg font-semibold tabular-nums text-ink">{formatMoney(order.total, currency)}</p>
              <div className="mt-auto pt-3">
                <Button variant="secondary" size="sm" className="w-full" onClick={() => openDetail(order)}>
                  View order
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* New order */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New order" className="sm:max-w-2xl">
        <div className="space-y-4">
          <ErrorBanner message={formError} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Type" htmlFor="order-type">
              <Select
                id="order-type"
                value={draft.type}
                onChange={(event) => setDraft((d) => ({ ...d, type: event.target.value as (typeof ORDER_TYPES)[number] }))}
              >
                {ORDER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.toLowerCase().replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Table" htmlFor="order-table">
              <Select
                id="order-table"
                value={draft.resourceId}
                onChange={(event) => setDraft((d) => ({ ...d, resourceId: event.target.value }))}
                disabled={draft.type !== "DINE_IN"}
              >
                <option value="">No table</option>
                {tables.map((table) => (
                  <option key={table.id} value={table.id}>
                    {table.name}
                    {table.status === "OCCUPIED" ? " (occupied)" : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Customer" htmlFor="order-customer">
              <Select
                id="order-customer"
                value={draft.customerId}
                onChange={(event) => setDraft((d) => ({ ...d, customerId: event.target.value }))}
              >
                <option value="">Walk-in</option>
                {customersQuery.data?.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.phone ? ` · ${customer.phone}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Note" htmlFor="order-note">
            <Textarea
              id="order-note"
              rows={2}
              value={draft.note}
              onChange={(event) => setDraft((d) => ({ ...d, note: event.target.value }))}
              placeholder="Allergies, delivery instructions…"
            />
          </Field>

          <div className="border-t border-border pt-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">Items</p>
              {addableMenuItems.length > 0 ? (
                <Select
                  className="h-9 w-52 text-sm"
                  value=""
                  onChange={(event) => {
                    const item = availableMenuItems.find((menuItem) => menuItem.id === event.target.value);
                    if (item) addDraftItem(item);
                  }}
                  aria-label="Add menu item"
                >
                  <option value="">Add item…</option>
                  {addableMenuItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {formatMoney(item.price, currency)}
                    </option>
                  ))}
                </Select>
              ) : null}
            </div>
            {draftItems.length === 0 ? (
              <p className="text-xs text-ink-faint">No items yet — add from the menu.</p>
            ) : (
              <div className="space-y-2">
                {draftItems.map((item, index) => (
                  <div key={index} className="flex flex-wrap items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Field label={index === 0 ? "Item" : undefined}>
                        <Input value={item.name} readOnly />
                      </Field>
                    </div>
                    <div className="w-20">
                      <Field label={index === 0 ? "Qty" : undefined}>
                        <Input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(event) => updateDraftItem(index, { quantity: event.target.value })}
                        />
                      </Field>
                    </div>
                    <div className="w-28">
                      <Field label={index === 0 ? "Unit price" : undefined}>
                        <Input
                          type="number"
                          min={0}
                          value={item.unitPrice}
                          onChange={(event) => updateDraftItem(index, { unitPrice: event.target.value })}
                        />
                      </Field>
                    </div>
                    <div className="w-36">
                      <Field label={index === 0 ? "Notes" : undefined}>
                        <Input
                          value={item.notes}
                          onChange={(event) => updateDraftItem(index, { notes: event.target.value })}
                          placeholder="No onions…"
                        />
                      </Field>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeDraftItem(index)}
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border pt-3">
            <div className="w-36">
              <Field label="Discount" htmlFor="order-discount">
                <Input
                  id="order-discount"
                  type="number"
                  min={0}
                  value={draft.discount}
                  onChange={(event) => setDraft((d) => ({ ...d, discount: event.target.value }))}
                />
              </Field>
            </div>
            <div className="text-right">
              <p className="text-sm text-ink-muted">Subtotal {formatMoney(draftSubtotal, currency)}</p>
              <p className="text-xl font-semibold tabular-nums text-ink">Total {formatMoney(draftTotal, currency)}</p>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={submitCreate} disabled={createOrder.isPending}>
              {createOrder.isPending ? "Creating…" : "Create order"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Detail */}
      <Modal open={viewing !== null} onClose={() => setViewing(null)} title={viewing?.orderNumber ?? ""}>
        {viewing ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone[viewing.status] ?? "neutral"}>{viewing.status.toLowerCase()}</Badge>
              <Badge tone={typeTone[viewing.type] ?? "neutral"}>{viewing.type.toLowerCase().replace(/_/g, " ")}</Badge>
              <Badge tone={payTone[viewing.paymentStatus] ?? "neutral"}>{viewing.paymentStatus.toLowerCase()}</Badge>
              {viewing.resource ? <Badge tone="neutral">{viewing.resource.name}</Badge> : null}
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Customer</dt>
                <dd className="text-right font-medium">{viewing.customer?.name ?? "Walk-in"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Opened</dt>
                <dd className="text-right">{formatDateTime(viewing.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">Server</dt>
                <dd className="text-right">{viewing.server.name}</dd>
              </div>
            </dl>
            {viewing.note ? (
              <div className="rounded-md bg-surface-muted px-3 py-2 text-sm text-ink-muted">{viewing.note}</div>
            ) : null}

            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Items</p>
              <ul className="space-y-2">
                {viewing.items.map((item) => (
                  <li key={item.id} className="rounded-md border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">
                          {item.name} <span className="text-ink-muted">× {item.quantity}</span>
                        </p>
                        {item.notes ? <p className="text-xs text-ink-faint">{item.notes}</p> : null}
                      </div>
                      <div className="text-right">
                        <p className="text-sm tabular-nums text-ink-muted">
                          {formatMoney(item.unitPrice * item.quantity, currency)}
                        </p>
                        <Badge tone={itemStatusTone[item.status] ?? "neutral"} className="mt-1">
                          {item.status.toLowerCase()}
                        </Badge>
                      </div>
                    </div>
                    {canUpdate && ["OPEN", "PREPARING", "READY", "SERVED"].includes(viewing.status) ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {itemActions(item).map((action) => (
                          <Button
                            key={action.status}
                            variant="secondary"
                            size="sm"
                            onClick={() => runItemStatus(viewing, item.id, action.status)}
                            disabled={setItemStatus.isPending}
                          >
                            {action.label}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1 border-t border-border pt-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-ink-muted">Subtotal</span>
                <span className="tabular-nums">{formatMoney(viewing.subtotal, currency)}</span>
              </div>
              {viewing.discount > 0 ? (
                <div className="flex justify-between gap-4">
                  <span className="text-ink-muted">Discount</span>
                  <span className="tabular-nums text-danger">−{formatMoney(viewing.discount, currency)}</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-4 text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(viewing.total, currency)}</span>
              </div>
            </div>

            {viewing.payments.length > 0 ? (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Payments</p>
                <ul className="space-y-1 text-sm">
                  {viewing.payments.map((payment: Payment) => (
                    <li key={payment.id} className="flex justify-between gap-4">
                      <span>
                        {payment.method.toLowerCase().replace(/_/g, " ")}{" "}
                        <span className="text-ink-faint">{payment.receivedAt ? formatDateTime(payment.receivedAt) : ""}</span>
                      </span>
                      <span className="tabular-nums text-ink-muted">{formatMoney(payment.amount, currency)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {canPay && viewing.total > 0 && viewing.paymentStatus !== "PAID" ? (
              <div className="space-y-3 border-t border-border pt-3">
                <ErrorBanner message={payError} />
                <p className="text-sm">
                  <span className="text-ink-muted">Paid </span>
                  <span className="font-medium tabular-nums">{formatMoney(totalPaid, currency)}</span>
                  <span className="text-ink-muted"> · Remaining </span>
                  <span className="font-medium tabular-nums">{formatMoney(remaining, currency)}</span>
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <Field label="Amount" htmlFor="pay-amount" className="w-36">
                    <Input
                      id="pay-amount"
                      type="number"
                      min={1}
                      value={payAmount}
                      onChange={(event) => setPayAmount(event.target.value)}
                    />
                  </Field>
                  <Field label="Method" htmlFor="pay-method" className="w-40">
                    <Select
                      id="pay-method"
                      value={payMethod}
                      onChange={(event) => setPayMethod(event.target.value as (typeof PAYMENT_METHODS)[number])}
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {method.toLowerCase().replace(/_/g, " ")}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Button type="button" variant="secondary" onClick={submitPayment} disabled={recordPayment.isPending}>
                    {recordPayment.isPending ? "Recording…" : "Record payment"}
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {orderActions(viewing).map((action) => (
                <Button
                  key={action.label}
                  variant={action.tone ?? "secondary"}
                  size="sm"
                  onClick={action.onClick}
                  disabled={setStatus.isPending || action.disabled}
                >
                  {action.label}
                </Button>
              ))}
              {canCancel && viewing.status !== "COMPLETED" && viewing.status !== "CANCELLED" && viewing.payments.length === 0 ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    if (window.confirm(`Delete order ${viewing.orderNumber}?`)) {
                      deleteOrder.mutate(viewing.id);
                      setViewing(null);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
