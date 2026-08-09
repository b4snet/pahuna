import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, RefreshCw, Sparkles } from "lucide-react";
import { z } from "zod";
import {
  serviceCreateSchema,
  serviceUpdateSchema,
  type Service,
} from "@pahuna/shared";
import { ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { formatMoney } from "../../lib/utils";
import { Badge } from "../../components/ui/Badge";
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
  useCreateService,
  useDeleteService,
  useServiceCategories,
  useServices,
  useUpdateService,
} from "./useCatalog";

type ServiceCreateFormValues = z.input<typeof serviceCreateSchema>;
type ServiceEditFormValues = z.input<typeof serviceUpdateSchema>;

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

export function ServicesTab() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const canManage = can("catalog:manage");

  const servicesQuery = useServices();
  const categoriesQuery = useServiceCategories();
  const createService = useCreateService();
  const updateService = useUpdateService();
  const deleteService = useDeleteService();

  const categories = categoriesQuery.data ?? [];

  const createForm = useForm<ServiceCreateFormValues>({
    resolver: zodResolver(serviceCreateSchema),
    defaultValues: {
      name: "",
      categoryId: null,
      description: "",
      price: undefined,
      durationMinutes: undefined,
      active: true,
    },
  });

  const editForm = useForm<ServiceEditFormValues>({
    resolver: zodResolver(serviceUpdateSchema),
    defaultValues: { name: "", categoryId: null, description: "", active: true },
  });

  const openCreate = () => {
    createForm.reset({
      name: "",
      categoryId: null,
      description: "",
      price: undefined,
      durationMinutes: undefined,
      active: true,
    });
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (service: Service) => {
    editForm.reset({
      name: service.name,
      categoryId: service.category?.id ?? null,
      description: service.description ?? "",
      price: service.price,
      durationMinutes: service.durationMinutes ?? undefined,
      active: service.active,
    });
    setFormError(null);
    setEditing(service);
  };

  const submitCreate = (values: ServiceCreateFormValues) => {
    setFormError(null);
    createService.mutate(
      { ...values, categoryId: values.categoryId || null },
      {
        onSuccess: () => {
          setCreateOpen(false);
          createForm.reset();
        },
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not create service"),
      },
    );
  };

  const submitEdit = (values: ServiceEditFormValues) => {
    if (!editing) return;
    setFormError(null);
    updateService.mutate(
      { id: editing.id, input: { ...values, categoryId: values.categoryId || null } },
      {
        onSuccess: () => setEditing(null),
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not save service"),
      },
    );
  };

  const handleDelete = (service: Service) => {
    if (confirmingId !== service.id) {
      setConfirmingId(service.id);
      return;
    }
    setConfirmingId(null);
    deleteService.mutate(service.id, {
      onError: (error) => {
        if (error instanceof ApiError) {
          alert(error.message);
        }
      },
    });
  };

  if (servicesQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{servicesQuery.data?.length ?? 0} services</p>
        {canManage ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            Add service
          </Button>
        ) : null}
      </div>

      {servicesQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          Couldn't load services.{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => servicesQuery.refetch()}
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </Card>
      ) : servicesQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">
          No services yet. Add your first service to bundle it into packages.
        </Card>
      ) : (
        <Card className="divide-y divide-border">
          {servicesQuery.data?.map((service) => (
            <div key={service.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                <Sparkles className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{service.name}</p>
                <p className="truncate text-xs text-ink-muted">
                  {service.category?.name ?? "Uncategorized"}
                  {service.durationMinutes ? ` · ${service.durationMinutes} min` : ""}
                </p>
              </div>
              <span className="text-sm font-medium tabular-nums text-ink">
                {formatMoney(service.price, currency)}
              </span>
              {!service.active ? <Badge tone="neutral">inactive</Badge> : null}
              {canManage ? (
                <div className="flex items-center gap-1">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(service)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={deleteService.isPending}
                    onClick={() => handleDelete(service)}
                  >
                    {confirmingId === service.id ? "Confirm?" : "Delete"}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </Card>
      )}

      {/* Create */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add service">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Name" htmlFor="service-name" error={createForm.formState.errors.name?.message} required>
            <Input id="service-name" placeholder="e.g. Photography" {...createForm.register("name")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category" htmlFor="service-category" error={createForm.formState.errors.categoryId?.message}>
              <Select
                id="service-category"
                {...createForm.register("categoryId", { setValueAs: (v) => (v === "" ? null : v) })}
              >
                <option value="">No category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Price" htmlFor="service-price" error={createForm.formState.errors.price?.message} required>
              <Input
                id="service-price"
                type="number"
                min={0}
                placeholder="0"
                {...createForm.register("price", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
          </div>
          <Field label="Duration (minutes)" htmlFor="service-duration" error={createForm.formState.errors.durationMinutes?.message}>
            <Input
              id="service-duration"
              type="number"
              min={1}
              placeholder="e.g. 120"
              {...createForm.register("durationMinutes", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
            />
          </Field>
          <Field label="Description" htmlFor="service-description" error={createForm.formState.errors.description?.message}>
            <Textarea id="service-description" rows={2} {...createForm.register("description")} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createService.isPending}>
              {createService.isPending ? "Adding…" : "Add service"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit */}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={`Edit ${editing?.name ?? ""}`}>
        {editing ? (
          <form onSubmit={editForm.handleSubmit(submitEdit)} className="space-y-4" noValidate>
            <ErrorBanner message={formError} />
            <Field label="Name" htmlFor="service-name" error={editForm.formState.errors.name?.message}>
              <Input id="service-name" {...editForm.register("name")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="service-category" error={editForm.formState.errors.categoryId?.message}>
                <Select
                  id="service-category"
                  {...editForm.register("categoryId", { setValueAs: (v) => (v === "" ? null : v) })}
                >
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Price" htmlFor="service-price" error={editForm.formState.errors.price?.message}>
                <Input
                  id="service-price"
                  type="number"
                  min={0}
                  {...editForm.register("price", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
                />
              </Field>
            </div>
            <Field label="Duration (minutes)" htmlFor="service-duration" error={editForm.formState.errors.durationMinutes?.message}>
              <Input
                id="service-duration"
                type="number"
                min={1}
                {...editForm.register("durationMinutes", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
            <Field label="Description" htmlFor="service-description" error={editForm.formState.errors.description?.message}>
              <Textarea id="service-description" rows={2} {...editForm.register("description")} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-primary" {...editForm.register("active")} />
              Active
            </label>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateService.isPending}>
                {updateService.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
