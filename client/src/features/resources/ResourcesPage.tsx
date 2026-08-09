import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Plus, RefreshCw, Search } from "lucide-react";
import { z } from "zod";
import {
  RESOURCE_STATUSES,
  RESOURCE_TYPES,
  resourceCreateSchema,
  resourceUpdateSchema,
  type BusinessDetails,
  type Resource,
} from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { formatMoney, parseList } from "../../lib/utils";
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
  useCreateResource,
  useResources,
  useUpdateResource,
} from "./useResources";

interface BusinessResponse {
  data: BusinessDetails;
}

type ResourceCreateFormValues = z.input<typeof resourceCreateSchema>;
type ResourceEditFormValues = z.input<typeof resourceUpdateSchema>;

const statusTone: Record<string, BadgeTone> = {
  AVAILABLE: "success",
  RESERVED: "info",
  OCCUPIED: "warning",
  CLEANING: "neutral",
  MAINTENANCE: "warning",
  OUT_OF_SERVICE: "danger",
};

const typeTone: Record<string, BadgeTone> = {
  TABLE: "neutral",
  HALL: "info",
  ROOM: "success",
  SPACE: "warning",
  OTHER: "neutral",
};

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

export function ResourcesPage() {
  const session = useAuthStore((s) => s.session);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Resource | null>(null);
  const [amenitiesText, setAmenitiesText] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const canCreate = can("resources:create");
  const canUpdate = can("resources:update");
  const currency = session?.business.currency ?? "INR";

  const resourcesQuery = useResources({
    search: debounced,
    type: typeFilter || undefined,
    status: statusFilter || undefined,
  });
  const businessQuery = useQuery({
    queryKey: ["business"],
    queryFn: () => api<BusinessResponse>("/business").then((r) => r.data),
  });
  const createResource = useCreateResource();
  const updateResource = useUpdateResource();

  const branches = businessQuery.data?.branches ?? [];

  const createForm = useForm<ResourceCreateFormValues>({
    resolver: zodResolver(resourceCreateSchema),
    defaultValues: {
      type: "TABLE",
      name: "",
      branchId: branches[0]?.id ?? "",
      description: "",
      capacity: undefined,
      floor: "",
      section: "",
      baseRate: undefined,
      sortOrder: 0,
      status: "AVAILABLE",
    },
  });

  const editForm = useForm<ResourceEditFormValues>({
    resolver: zodResolver(resourceUpdateSchema),
    defaultValues: {
      type: "TABLE",
      name: "",
      branchId: "",
      active: true,
      status: "AVAILABLE",
    },
  });

  const openCreate = () => {
    createForm.reset({
      type: "TABLE",
      name: "",
      branchId: branches[0]?.id ?? "",
      description: "",
      capacity: undefined,
      floor: "",
      section: "",
      baseRate: undefined,
      sortOrder: 0,
      status: "AVAILABLE",
    });
    setAmenitiesText("");
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (resource: Resource) => {
    editForm.reset({
      type: resource.type as (typeof RESOURCE_TYPES)[number],
      name: resource.name,
      branchId: resource.branch?.id ?? "",
      description: resource.description ?? "",
      capacity: resource.capacity ?? undefined,
      floor: resource.floor ?? "",
      section: resource.section ?? "",
      baseRate: resource.baseRate ?? undefined,
      sortOrder: resource.sortOrder,
      status: resource.status as (typeof RESOURCE_STATUSES)[number],
      active: resource.active,
    });
    setAmenitiesText(resource.amenities.join(", "));
    setFormError(null);
    setEditing(resource);
  };

  const submitCreate = (values: ResourceCreateFormValues) => {
    setFormError(null);
    createResource.mutate(
      { ...values, amenities: parseList(amenitiesText) },
      {
        onSuccess: () => {
          setCreateOpen(false);
          setAmenitiesText("");
        },
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not create resource"),
      },
    );
  };

  const submitEdit = (values: ResourceEditFormValues) => {
    if (!editing) return;
    setFormError(null);
    updateResource.mutate(
      { id: editing.id, input: { ...values, amenities: parseList(amenitiesText) } },
      {
        onSuccess: () => {
          setEditing(null);
          setAmenitiesText("");
        },
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not save resource"),
      },
    );
  };

  const quickStatus = (resource: Resource, status: string) => {
    updateResource.mutate({
      id: resource.id,
      input: { status: status as (typeof RESOURCE_STATUSES)[number] },
    });
  };

  const toggleActive = (resource: Resource) => {
    updateResource.mutate({ id: resource.id, input: { active: !resource.active } });
  };

  if (resourcesQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Resources</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Tables, halls, rooms and spaces you can reserve.
          </p>
        </div>
        {canCreate ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            Add resource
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
            placeholder="Search resources…"
            className="pl-9"
            aria-label="Search resources"
          />
        </div>
        <div className="flex gap-3">
          <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filter by type">
            <option value="">All types</option>
            {RESOURCE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type.toLowerCase()}
              </option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {RESOURCE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.toLowerCase().replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {resourcesQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          Couldn't load resources.{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => resourcesQuery.refetch()}
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </Card>
      ) : resourcesQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No resources yet.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resourcesQuery.data?.map((resource) => (
            <Card key={resource.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" aria-hidden />
                  <p className="text-sm font-semibold text-ink">{resource.name}</p>
                </div>
                <Badge tone={typeTone[resource.type] ?? "neutral"}>{resource.type.toLowerCase()}</Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone={statusTone[resource.status] ?? "neutral"}>
                  {resource.status.toLowerCase().replace(/_/g, " ")}
                </Badge>
                {!resource.active ? <Badge tone="neutral">inactive</Badge> : null}
              </div>
              <p className="mt-2 text-xs text-ink-muted">
                {resource.branch?.name ?? "No branch"}
                {resource.floor ? ` · Floor ${resource.floor}` : ""}
                {resource.capacity ? ` · ${resource.capacity} capacity` : ""}
              </p>
              {resource.baseRate != null ? (
                <p className="mt-1 text-sm font-medium tabular-nums text-ink">
                  {formatMoney(resource.baseRate, currency)}
                </p>
              ) : null}
              {resource.amenities.length > 0 ? (
                <p className="mt-2 line-clamp-2 text-xs text-ink-faint">
                  {resource.amenities.join(", ")}
                </p>
              ) : null}
              {canUpdate ? (
                <div className="mt-auto flex items-center gap-2 pt-3">
                  <Select
                    value={resource.status}
                    onChange={(event) => quickStatus(resource, event.target.value)}
                    className="h-8 px-2 text-xs"
                    aria-label={`Status for ${resource.name}`}
                  >
                    {RESOURCE_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status.toLowerCase().replace(/_/g, " ")}
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleActive(resource)}
                    disabled={updateResource.isPending}
                  >
                    {resource.active ? "Deactivate" : "Activate"}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => openEdit(resource)}>
                    Edit
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {/* Create */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add resource">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor="create-type" error={createForm.formState.errors.type?.message} required>
              <Select id="create-type" {...createForm.register("type")}>
                {RESOURCE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Branch" htmlFor="create-branch" error={createForm.formState.errors.branchId?.message} required>
              <Select id="create-branch" {...createForm.register("branchId")}>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Name" htmlFor="create-name" error={createForm.formState.errors.name?.message} required>
            <Input id="create-name" placeholder="e.g. Garden Hall" {...createForm.register("name")} />
          </Field>
          <Field label="Description" htmlFor="create-description" error={createForm.formState.errors.description?.message}>
            <Textarea id="create-description" rows={2} {...createForm.register("description")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Capacity" htmlFor="create-capacity" error={createForm.formState.errors.capacity?.message}>
              <Input
                id="create-capacity"
                type="number"
                min={1}
                placeholder="e.g. 120"
                {...createForm.register("capacity", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
            <Field label="Floor" htmlFor="create-floor" error={createForm.formState.errors.floor?.message}>
              <Input id="create-floor" placeholder="e.g. Ground" {...createForm.register("floor")} />
            </Field>
            <Field label="Section" htmlFor="create-section" error={createForm.formState.errors.section?.message}>
              <Input id="create-section" placeholder="e.g. East" {...createForm.register("section")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Base rate" htmlFor="create-rate" error={createForm.formState.errors.baseRate?.message}>
              <Input
                id="create-rate"
                type="number"
                min={0}
                placeholder="0"
                {...createForm.register("baseRate", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
            <Field label="Sort order" htmlFor="create-sort" error={createForm.formState.errors.sortOrder?.message}>
              <Input
                id="create-sort"
                type="number"
                min={0}
                placeholder="0"
                {...createForm.register("sortOrder", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
            <Field label="Status" htmlFor="create-status" error={createForm.formState.errors.status?.message}>
              <Select id="create-status" {...createForm.register("status")}>
                {RESOURCE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status.toLowerCase().replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Amenities" htmlFor="create-amenities" hint="Comma-separated, e.g. Projector, Stage">
            <Input
              id="create-amenities"
              value={amenitiesText}
              onChange={(event) => setAmenitiesText(event.target.value)}
              placeholder="Projector, Stage, Sound system"
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createResource.isPending}>
              {createResource.isPending ? "Adding…" : "Add resource"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit */}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={`Edit ${editing?.name ?? ""}`}>
        {editing ? (
          <form onSubmit={editForm.handleSubmit(submitEdit)} className="space-y-4" noValidate>
            <ErrorBanner message={formError} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type" htmlFor="edit-type" error={editForm.formState.errors.type?.message}>
                <Select id="edit-type" {...editForm.register("type")}>
                  {RESOURCE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type.toLowerCase()}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Branch" htmlFor="edit-branch" error={editForm.formState.errors.branchId?.message}>
                <Select id="edit-branch" {...editForm.register("branchId")}>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Name" htmlFor="edit-name" error={editForm.formState.errors.name?.message}>
              <Input id="edit-name" {...editForm.register("name")} />
            </Field>
            <Field label="Description" htmlFor="edit-description" error={editForm.formState.errors.description?.message}>
              <Textarea id="edit-description" rows={2} {...editForm.register("description")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Capacity" htmlFor="edit-capacity" error={editForm.formState.errors.capacity?.message}>
                <Input
                  id="edit-capacity"
                  type="number"
                  min={1}
                  {...editForm.register("capacity", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
                />
              </Field>
              <Field label="Floor" htmlFor="edit-floor" error={editForm.formState.errors.floor?.message}>
                <Input id="edit-floor" {...editForm.register("floor")} />
              </Field>
              <Field label="Section" htmlFor="edit-section" error={editForm.formState.errors.section?.message}>
                <Input id="edit-section" {...editForm.register("section")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Base rate" htmlFor="edit-rate" error={editForm.formState.errors.baseRate?.message}>
                <Input
                  id="edit-rate"
                  type="number"
                  min={0}
                  {...editForm.register("baseRate", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
                />
              </Field>
              <Field label="Sort order" htmlFor="edit-sort" error={editForm.formState.errors.sortOrder?.message}>
                <Input
                  id="edit-sort"
                  type="number"
                  min={0}
                  {...editForm.register("sortOrder", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
                />
              </Field>
              <Field label="Status" htmlFor="edit-status" error={editForm.formState.errors.status?.message}>
                <Select id="edit-status" {...editForm.register("status")}>
                  {RESOURCE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.toLowerCase().replace(/_/g, " ")}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Amenities" htmlFor="edit-amenities" hint="Comma-separated, e.g. Projector, Stage">
              <Input
                id="edit-amenities"
                value={amenitiesText}
                onChange={(event) => setAmenitiesText(event.target.value)}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-primary" {...editForm.register("active")} />
              Active
            </label>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateResource.isPending}>
                {updateResource.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
