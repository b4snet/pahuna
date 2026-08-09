import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FolderOpen, Pencil, Plus, RefreshCw } from "lucide-react";
import { z } from "zod";
import {
  serviceCategoryCreateSchema,
  serviceCategoryUpdateSchema,
  type ServiceCategory,
} from "@pahuna/shared";
import { ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { PageLoader } from "../../components/ui/Spinner";
import { Textarea } from "../../components/ui/Textarea";
import {
  useCreateCategory,
  useDeleteCategory,
  useServiceCategories,
  useUpdateCategory,
} from "./useCatalog";

type CategoryCreateFormValues = z.input<typeof serviceCategoryCreateSchema>;
type CategoryEditFormValues = z.input<typeof serviceCategoryUpdateSchema>;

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

export function CategoriesTab() {
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceCategory | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const canManage = can("catalog:manage");

  const categoriesQuery = useServiceCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const createForm = useForm<CategoryCreateFormValues>({
    resolver: zodResolver(serviceCategoryCreateSchema),
    defaultValues: { name: "", description: "", sortOrder: 0 },
  });

  const editForm = useForm<CategoryEditFormValues>({
    resolver: zodResolver(serviceCategoryUpdateSchema),
    defaultValues: { name: "", description: "", sortOrder: 0 },
  });

  const openCreate = () => {
    createForm.reset({ name: "", description: "", sortOrder: 0 });
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (category: ServiceCategory) => {
    editForm.reset({
      name: category.name,
      description: category.description ?? "",
      sortOrder: category.sortOrder,
    });
    setFormError(null);
    setEditing(category);
  };

  const submitCreate = (values: CategoryCreateFormValues) => {
    setFormError(null);
    createCategory.mutate(
      { ...values, sortOrder: values.sortOrder ?? 0 },
      {
        onSuccess: () => setCreateOpen(false),
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not create category"),
      },
    );
  };

  const submitEdit = (values: CategoryEditFormValues) => {
    if (!editing) return;
    setFormError(null);
    updateCategory.mutate(
      { id: editing.id, input: { ...values, sortOrder: values.sortOrder ?? 0 } },
      {
        onSuccess: () => setEditing(null),
        onError: (error) =>
          setFormError(error instanceof ApiError ? error.message : "Could not save category"),
      },
    );
  };

  const handleDelete = (category: ServiceCategory) => {
    if (confirmingId !== category.id) {
      setConfirmingId(category.id);
      return;
    }
    setConfirmingId(null);
    deleteCategory.mutate(category.id, {
      onError: (error) => {
        if (error instanceof ApiError) {
          alert(error.message);
        }
      },
    });
  };

  if (categoriesQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          {categoriesQuery.data?.length ?? 0} categories
        </p>
        {canManage ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            Add category
          </Button>
        ) : null}
      </div>

      {categoriesQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          Couldn't load categories.{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => categoriesQuery.refetch()}
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </Card>
      ) : categoriesQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">
          No categories yet. Group your services into categories.
        </Card>
      ) : (
        <Card className="divide-y divide-border">
          {categoriesQuery.data?.map((category) => (
            <div key={category.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                <FolderOpen className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{category.name}</p>
                <p className="truncate text-xs text-ink-muted">
                  {category.description || "No description"}
                </p>
              </div>
              <span className="text-xs text-ink-faint">
                {category.serviceCount} service{category.serviceCount === 1 ? "" : "s"}
              </span>
              {canManage ? (
                <div className="flex items-center gap-1">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(category)}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={deleteCategory.isPending}
                    onClick={() => handleDelete(category)}
                  >
                    {confirmingId === category.id ? "Confirm?" : "Delete"}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </Card>
      )}

      {/* Create */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add category">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Name" htmlFor="cat-name" error={createForm.formState.errors.name?.message} required>
            <Input id="cat-name" placeholder="e.g. Venue Add-ons" {...createForm.register("name")} />
          </Field>
          <Field label="Description" htmlFor="cat-description" error={createForm.formState.errors.description?.message}>
            <Textarea id="cat-description" rows={2} {...createForm.register("description")} />
          </Field>
          <Field label="Sort order" htmlFor="cat-sort" error={createForm.formState.errors.sortOrder?.message}>
            <Input
              id="cat-sort"
              type="number"
              min={0}
              {...createForm.register("sortOrder", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createCategory.isPending}>
              {createCategory.isPending ? "Adding…" : "Add category"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit */}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={`Edit ${editing?.name ?? ""}`}>
        {editing ? (
          <form onSubmit={editForm.handleSubmit(submitEdit)} className="space-y-4" noValidate>
            <ErrorBanner message={formError} />
            <Field label="Name" htmlFor="cat-name" error={editForm.formState.errors.name?.message}>
              <Input id="cat-name" {...editForm.register("name")} />
            </Field>
            <Field label="Description" htmlFor="cat-description" error={editForm.formState.errors.description?.message}>
              <Textarea id="cat-description" rows={2} {...editForm.register("description")} />
            </Field>
            <Field label="Sort order" htmlFor="cat-sort" error={editForm.formState.errors.sortOrder?.message}>
              <Input
                id="cat-sort"
                type="number"
                min={0}
                {...editForm.register("sortOrder", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateCategory.isPending}>
                {updateCategory.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
