import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Package, Plus, RefreshCw, Trash2 } from "lucide-react";
import { z } from "zod";
import {
  packageCreateSchema,
  type Package as PackageModel,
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
  useCreatePackage,
  useDeletePackage,
  usePackages,
  useServices,
  useUpdatePackage,
} from "./useCatalog";

type PackageFormValues = z.input<typeof packageCreateSchema>;

interface PackageItemDraft {
  serviceId: string;
  included: boolean;
  quantity: string;
  price: string;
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

function buildItems(drafts: PackageItemDraft[]) {
  const items = drafts
    .filter((draft) => draft.serviceId)
    .map((draft) => ({
      serviceId: draft.serviceId,
      included: draft.included,
      quantity: draft.quantity === "" ? undefined : Number(draft.quantity),
      price: draft.price === "" ? undefined : Number(draft.price),
    }));
  return items.length > 0 ? items : undefined;
}

function toDrafts(items: PackageModel["items"]): PackageItemDraft[] {
  return items.map((item) => ({
    serviceId: item.serviceId,
    included: item.included,
    quantity: item.quantity == null ? "" : String(item.quantity),
    price: item.price == null ? "" : String(item.price),
  }));
}

export function PackagesTab() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<PackageModel | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<PackageItemDraft[]>([]);

  const canManage = can("catalog:manage");

  const packagesQuery = usePackages();
  const servicesQuery = useServices();
  const createPackage = useCreatePackage();
  const updatePackage = useUpdatePackage();
  const deletePackage = useDeletePackage();

  const services = servicesQuery.data ?? [];

  const createForm = useForm<PackageFormValues>({
    resolver: zodResolver(packageCreateSchema),
    defaultValues: {
      name: "",
      description: "",
      basePrice: undefined,
      terms: "",
      capacity: undefined,
      active: true,
    },
  });

  const editForm = useForm<PackageFormValues>({
    resolver: zodResolver(packageCreateSchema),
    defaultValues: { name: "", description: "", terms: "", active: true },
  });

  const openCreate = () => {
    createForm.reset({
      name: "",
      description: "",
      basePrice: undefined,
      terms: "",
      capacity: undefined,
      active: true,
    });
    setDrafts([{ serviceId: "", included: true, quantity: "", price: "" }]);
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (pkg: PackageModel) => {
    editForm.reset({
      name: pkg.name,
      description: pkg.description ?? "",
      basePrice: pkg.basePrice ?? undefined,
      terms: pkg.terms ?? "",
      capacity: pkg.capacity ?? undefined,
      active: pkg.active,
    });
    setDrafts(toDrafts(pkg.items).concat({ serviceId: "", included: true, quantity: "", price: "" }));
    setFormError(null);
    setEditing(pkg);
  };

  const updateDraft = (index: number, patch: Partial<PackageItemDraft>) => {
    setDrafts((current) => current.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)));
  };

  const removeDraft = (index: number) => {
    setDrafts((current) => current.filter((_, i) => i !== index));
  };

  const submitCreate = (values: PackageFormValues) => {
    setFormError(null);
    createPackage.mutate(
      { ...values, items: buildItems(drafts) },
      {
        onSuccess: () => {
          setCreateOpen(false);
          setDrafts([]);
        },
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not create package"),
      },
    );
  };

  const submitEdit = (values: PackageFormValues) => {
    if (!editing) return;
    setFormError(null);
    updatePackage.mutate(
      { id: editing.id, input: { ...values, items: buildItems(drafts) } },
      {
        onSuccess: () => {
          setEditing(null);
          setDrafts([]);
        },
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not save package"),
      },
    );
  };

  const handleDelete = (pkg: PackageModel) => {
    if (confirmingId !== pkg.id) {
      setConfirmingId(pkg.id);
      return;
    }
    setConfirmingId(null);
    deletePackage.mutate(pkg.id, {
      onError: (error) => {
        if (error instanceof ApiError) {
          alert(error.message);
        }
      },
    });
  };

  if (packagesQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{packagesQuery.data?.length ?? 0} packages</p>
        {canManage ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            Add package
          </Button>
        ) : null}
      </div>

      {packagesQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          Couldn't load packages.{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => packagesQuery.refetch()}
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </Card>
      ) : packagesQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">
          No packages yet. Bundle services into a package your guests can book.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {packagesQuery.data?.map((pkg) => (
            <Card key={pkg.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-primary" aria-hidden />
                  <p className="text-sm font-semibold text-ink">{pkg.name}</p>
                </div>
                {!pkg.active ? <Badge tone="neutral">inactive</Badge> : null}
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                {pkg.description || "No description"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {pkg.items.map((item) => (
                  <Badge key={item.serviceId} tone={item.included ? "success" : "neutral"}>
                    {item.serviceName}
                  </Badge>
                ))}
                {pkg.items.length === 0 ? <Badge tone="neutral">no services</Badge> : null}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-faint">
                {pkg.basePrice != null ? (
                  <span className="text-sm font-medium tabular-nums text-ink">
                    {formatMoney(pkg.basePrice, currency)}
                  </span>
                ) : null}
                {pkg.capacity ? <span>{pkg.capacity} max guests</span> : null}
                <span>{pkg.items.length} item{pkg.items.length === 1 ? "" : "s"}</span>
              </div>
              {canManage ? (
                <div className="mt-auto flex items-center gap-1 pt-3">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(pkg)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={deletePackage.isPending}
                    onClick={() => handleDelete(pkg)}
                  >
                    {confirmingId === pkg.id ? "Confirm?" : "Delete"}
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {/* Create / edit */}
      <Modal
        open={createOpen || editing !== null}
        onClose={() => {
          setCreateOpen(false);
          setEditing(null);
        }}
        title={editing ? `Edit ${editing.name}` : "Add package"}
        className="sm:max-w-xl"
      >
        <form
          onSubmit={
            editing
              ? editForm.handleSubmit(submitEdit)
              : createForm.handleSubmit(submitCreate)
          }
          className="space-y-4"
          noValidate
        >
          <ErrorBanner message={formError} />
          <Field
            label="Name"
            htmlFor="pkg-name"
            error={(editing ? editForm : createForm).formState.errors.name?.message}
            required
          >
            <Input id="pkg-name" placeholder="e.g. Grand Wedding Package" {...(editing ? editForm : createForm).register("name")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Base price"
              htmlFor="pkg-base"
              error={(editing ? editForm : createForm).formState.errors.basePrice?.message}
            >
              <Input
                id="pkg-base"
                type="number"
                min={0}
                placeholder="0"
                {...(editing ? editForm : createForm).register("basePrice", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
            <Field
              label="Max guests"
              htmlFor="pkg-capacity"
              error={(editing ? editForm : createForm).formState.errors.capacity?.message}
            >
              <Input
                id="pkg-capacity"
                type="number"
                min={1}
                placeholder="e.g. 300"
                {...(editing ? editForm : createForm).register("capacity", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
          </div>
          <Field
            label="Description"
            htmlFor="pkg-description"
            error={(editing ? editForm : createForm).formState.errors.description?.message}
          >
            <Textarea id="pkg-description" rows={2} {...(editing ? editForm : createForm).register("description")} />
          </Field>
          <Field
            label="Terms"
            htmlFor="pkg-terms"
            error={(editing ? editForm : createForm).formState.errors.terms?.message}
          >
            <Textarea id="pkg-terms" rows={2} placeholder="Cancellation, inclusions…" {...(editing ? editForm : createForm).register("terms")} />
          </Field>

          <div>
            <p className="mb-2 text-sm font-medium text-ink">Included services</p>
            {services.length === 0 ? (
              <p className="text-xs text-ink-faint">
                Add services first — a package bundles the services you sell.
              </p>
            ) : (
              <div className="space-y-2">
                {drafts.map((draft, index) => (
                  <div key={index} className="flex flex-wrap items-end gap-2 rounded-md border border-border p-2">
                    <div className="min-w-[140px] flex-1">
                      <Select
                        value={draft.serviceId}
                        onChange={(event) => updateDraft(index, { serviceId: event.target.value })}
                        aria-label="Service"
                        className="h-9"
                      >
                        <option value="">Select service…</option>
                        {services.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <label className="flex items-center gap-1.5 pb-2 text-xs text-ink-muted">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={draft.included}
                        onChange={(event) => updateDraft(index, { included: event.target.checked })}
                      />
                      Included
                    </label>
                    <Input
                      type="number"
                      min={1}
                      placeholder="Qty"
                      aria-label="Quantity"
                      className="h-9 w-20"
                      value={draft.quantity}
                      onChange={(event) => updateDraft(index, { quantity: event.target.value })}
                    />
                    <Input
                      type="number"
                      min={0}
                      placeholder="Price"
                      aria-label="Price"
                      className="h-9 w-24"
                      value={draft.price}
                      onChange={(event) => updateDraft(index, { price: event.target.value })}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeDraft(index)}
                      aria-label="Remove service"
                      disabled={drafts.length === 1}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setDrafts((current) => [
                      ...current,
                      { serviceId: "", included: true, quantity: "", price: "" },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add service
                </Button>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary"
              {...(editing ? editForm : createForm).register("active")}
            />
            Active
          </label>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setCreateOpen(false);
                setEditing(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createPackage.isPending || updatePackage.isPending}>
              {createPackage.isPending || updatePackage.isPending
                ? "Saving…"
                : editing
                  ? "Save changes"
                  : "Add package"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
