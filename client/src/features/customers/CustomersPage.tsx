import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MapPin, Pencil, Phone, Plus, RefreshCw, Search, StickyNote } from "lucide-react";
import { z } from "zod";
import {
  customerCreateSchema,
  customerUpdateSchema,
  type Customer,
} from "@pahuna/shared";
import { ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { parseList } from "../../lib/utils";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { PageLoader } from "../../components/ui/Spinner";
import { Textarea } from "../../components/ui/Textarea";
import {
  useAddCustomerNote,
  useCreateCustomer,
  useCustomerDetail,
  useCustomers,
  useUpdateCustomer,
} from "./useCustomers";

type CustomerCreateFormValues = z.input<typeof customerCreateSchema>;
type CustomerEditFormValues = z.input<typeof customerUpdateSchema>;

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger"
    >
      {message}
    </div>
  );
}

export function CustomersPage() {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const [tagsText, setTagsText] = useState("");
  const [noteText, setNoteText] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const canCreate = can("customers:create");
  const canUpdate = can("customers:update");

  const customersQuery = useCustomers(debounced);
  const detailQuery = useCustomerDetail(viewing?.id ?? null);
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();
  const addNote = useAddCustomerNote();

  const createForm = useForm<CustomerCreateFormValues>({
    resolver: zodResolver(customerCreateSchema),
    defaultValues: { name: "", phone: "", email: "", address: "" },
  });

  const editForm = useForm<CustomerEditFormValues>({
    resolver: zodResolver(customerUpdateSchema),
    defaultValues: { name: "", phone: "", email: "", address: "", active: true },
  });

  const openCreate = () => {
    createForm.reset({ name: "", phone: "", email: "", address: "" });
    setTagsText("");
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (customer: Customer) => {
    editForm.reset({
      name: customer.name,
      phone: customer.phone ?? "",
      email: customer.email ?? "",
      address: customer.address ?? "",
      active: customer.active,
    });
    setTagsText(customer.tags.join(", "));
    setFormError(null);
    setEditing(customer);
  };

  const submitCreate = (values: CustomerCreateFormValues) => {
    setFormError(null);
    createCustomer.mutate(
      { ...values, tags: parseList(tagsText) },
      {
        onSuccess: () => {
          setCreateOpen(false);
          setTagsText("");
        },
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not create customer"),
      },
    );
  };

  const submitEdit = (values: CustomerEditFormValues) => {
    if (!editing) return;
    setFormError(null);
    updateCustomer.mutate(
      { id: editing.id, input: { ...values, tags: parseList(tagsText) } },
      {
        onSuccess: () => {
          setEditing(null);
          setTagsText("");
        },
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not save customer"),
      },
    );
  };

  const submitNote = () => {
    if (!viewing || !noteText.trim()) return;
    addNote.mutate({ id: viewing.id, input: { note: noteText.trim() } });
    setNoteText("");
  };

  const toggleActive = () => {
    if (!viewing) return;
    updateCustomer.mutate({ id: viewing.id, input: { active: !viewing.active } });
  };

  if (customersQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Your guest list — find anyone by name, phone or email.
          </p>
        </div>
        {canCreate ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            Add customer
          </Button>
        ) : null}
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search customers…"
          className="pl-9"
          aria-label="Search customers"
        />
      </div>

      {customersQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          Couldn't load customers.{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => customersQuery.refetch()}
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </Card>
      ) : customersQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">
          {debounced ? "No customers match your search." : "No customers yet."}
        </Card>
      ) : (
        <Card className="divide-y divide-border">
          {customersQuery.data?.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => setViewing(customer)}
              className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                {initials(customer.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{customer.name}</span>
                <span className="block truncate text-xs text-ink-muted">
                  {customer.phone || customer.email || "No contact details"}
                </span>
              </span>
              {customer.tags.length > 0 ? (
                <span className="hidden gap-1 sm:flex">
                  {customer.tags.slice(0, 2).map((tag) => (
                    <Badge key={tag} tone="info">
                      {tag}
                    </Badge>
                  ))}
                </span>
              ) : null}
              <span className="text-xs text-ink-faint">
                {customer.bookingCount ?? 0} booking{(customer.bookingCount ?? 0) === 1 ? "" : "s"}
              </span>
              {!customer.active ? <Badge tone="neutral">inactive</Badge> : null}
            </button>
          ))}
        </Card>
      )}

      {/* Detail */}
      <Modal open={viewing !== null} onClose={() => setViewing(null)} title={viewing?.name ?? ""}>
        {viewing ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                {viewing.phone ? (
                  <p className="flex items-center gap-2 text-sm text-ink">
                    <Phone className="h-4 w-4 text-ink-faint" aria-hidden />
                    {viewing.phone}
                  </p>
                ) : null}
                {viewing.email ? <p className="text-sm text-ink-muted">{viewing.email}</p> : null}
                {viewing.address ? (
                  <p className="flex items-center gap-2 text-sm text-ink-muted">
                    <MapPin className="h-4 w-4 text-ink-faint" aria-hidden />
                    {viewing.address}
                  </p>
                ) : null}
              </div>
              {canUpdate ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setViewing(null);
                    openEdit(viewing);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                  Edit
                </Button>
              ) : null}
            </div>

            {viewing.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {viewing.tags.map((tag) => (
                  <Badge key={tag} tone="info">
                    {tag}
                  </Badge>
                ))}
              </div>
            ) : null}

            <div className="flex gap-6 rounded-md bg-surface-muted px-4 py-3 text-sm">
              <span className="text-ink">
                <strong className="tabular-nums">{detailQuery.data?.bookings ?? 0}</strong>{" "}
                <span className="text-ink-muted">bookings</span>
              </span>
              <span className="text-ink">
                <strong className="tabular-nums">{detailQuery.data?.payments ?? 0}</strong>{" "}
                <span className="text-ink-muted">payments</span>
              </span>
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium text-ink">
                <StickyNote className="h-4 w-4 text-ink-faint" aria-hidden />
                Notes
              </h3>
              {canUpdate ? (
                <div className="mb-3 space-y-2">
                  <Textarea
                    rows={2}
                    value={noteText}
                    onChange={(event) => setNoteText(event.target.value)}
                    placeholder="Add a note…"
                  />
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      onClick={submitNote}
                      disabled={addNote.isPending || !noteText.trim()}
                    >
                      Add note
                    </Button>
                  </div>
                </div>
              ) : null}
              <div className="space-y-3">
                {(detailQuery.data?.notes ?? []).length === 0 ? (
                  <p className="text-sm text-ink-faint">No notes yet.</p>
                ) : null}
                {detailQuery.data?.notes.map((note) => (
                  <div key={note.id} className="rounded-md border border-border p-3">
                    <p className="whitespace-pre-wrap text-sm text-ink">{note.note}</p>
                    <p className="mt-1.5 text-xs text-ink-faint">
                      {note.user.name} · {new Date(note.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {canUpdate ? (
              <div className="flex justify-end border-t border-border pt-4">
                <Button variant="ghost" onClick={toggleActive} disabled={updateCustomer.isPending}>
                  {viewing.active ? "Deactivate" : "Reactivate"}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Create */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add customer">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Full name" htmlFor="name" error={createForm.formState.errors.name?.message} required>
            <Input id="name" autoComplete="off" placeholder="e.g. Priya Sharma" {...createForm.register("name")} />
          </Field>
          <Field label="Phone" htmlFor="phone" error={createForm.formState.errors.phone?.message}>
            <Input id="phone" autoComplete="off" placeholder="+91 90000 00000" {...createForm.register("phone")} />
          </Field>
          <Field label="Email" htmlFor="email" error={createForm.formState.errors.email?.message}>
            <Input id="email" type="email" autoComplete="off" placeholder="person@example.com" {...createForm.register("email")} />
          </Field>
          <Field label="Address" htmlFor="address" error={createForm.formState.errors.address?.message}>
            <Input id="address" autoComplete="off" placeholder="Locality, city" {...createForm.register("address")} />
          </Field>
          <Field label="Tags" htmlFor="tags" hint="Comma-separated, e.g. VIP, Birthday">
            <Input
              id="tags"
              value={tagsText}
              onChange={(event) => setTagsText(event.target.value)}
              placeholder="VIP, Corporate, Birthday"
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createCustomer.isPending}>
              {createCustomer.isPending ? "Adding…" : "Add customer"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit */}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={`Edit ${editing?.name ?? ""}`}>
        {editing ? (
          <form onSubmit={editForm.handleSubmit(submitEdit)} className="space-y-4" noValidate>
            <ErrorBanner message={formError} />
            <Field label="Full name" htmlFor="name" error={editForm.formState.errors.name?.message} required>
              <Input id="name" autoComplete="off" {...editForm.register("name")} />
            </Field>
            <Field label="Phone" htmlFor="phone" error={editForm.formState.errors.phone?.message}>
              <Input id="phone" autoComplete="off" {...editForm.register("phone")} />
            </Field>
            <Field label="Email" htmlFor="email" error={editForm.formState.errors.email?.message}>
              <Input id="email" type="email" autoComplete="off" {...editForm.register("email")} />
            </Field>
            <Field label="Address" htmlFor="address" error={editForm.formState.errors.address?.message}>
              <Input id="address" autoComplete="off" {...editForm.register("address")} />
            </Field>
            <Field label="Tags" htmlFor="tags" hint="Comma-separated, e.g. VIP, Birthday">
              <Input
                id="tags"
                value={tagsText}
                onChange={(event) => setTagsText(event.target.value)}
                placeholder="VIP, Corporate, Birthday"
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-primary" {...editForm.register("active")} />
              Active customer
            </label>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateCustomer.isPending}>
                {updateCustomer.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
