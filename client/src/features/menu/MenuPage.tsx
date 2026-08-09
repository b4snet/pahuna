import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FolderOpen, Pizza, Plus, Search, Trash2 } from "lucide-react";
import { z } from "zod";
import {
  menuCategoryCreateSchema,
  menuCategoryUpdateSchema,
  menuItemCreateSchema,
  menuItemUpdateSchema,
  type MenuCategory,
  type MenuItem,
} from "@pahuna/shared";
import { ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { cn, formatMoney } from "../../lib/utils";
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
  useCreateMenuCategory,
  useCreateMenuItem,
  useDeleteMenuCategory,
  useDeleteMenuItem,
  useMenuCategories,
  useMenuItems,
  useUpdateMenuCategory,
  useUpdateMenuItem,
} from "./useMenu";

type TabId = "items" | "categories";

const TABS: { id: TabId; label: string; icon: typeof Pizza }[] = [
  { id: "items", label: "Menu items", icon: Pizza },
  { id: "categories", label: "Categories", icon: FolderOpen },
];

type ItemCreateFormValues = z.input<typeof menuItemCreateSchema>;
type ItemEditFormValues = z.input<typeof menuItemUpdateSchema>;
type CategoryCreateFormValues = z.input<typeof menuCategoryCreateSchema>;
type CategoryEditFormValues = z.input<typeof menuCategoryUpdateSchema>;

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
      {message}
    </div>
  );
}

function MenuItemsTab() {
  const session = useAuthStore((s) => s.session);
  const currency = session?.business.currency ?? "INR";
  const canManage = can("menu:manage");

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const categoriesQuery = useMenuCategories();
  const itemsQuery = useMenuItems({
    search: debounced,
    categoryId: categoryFilter || undefined,
  });
  const createItem = useCreateMenuItem();
  const updateItem = useUpdateMenuItem();
  const deleteItem = useDeleteMenuItem();

  const createForm = useForm<ItemCreateFormValues>({
    resolver: zodResolver(menuItemCreateSchema),
    defaultValues: { name: "", categoryId: "", description: "", price: 0, available: true, preparationMinutes: undefined, sortOrder: 0 },
  });
  const editForm = useForm<ItemEditFormValues>({
    resolver: zodResolver(menuItemUpdateSchema),
    defaultValues: { name: "", categoryId: "", description: "", price: 0, available: true, preparationMinutes: undefined, sortOrder: 0 },
  });

  const openCreate = () => {
    createForm.reset({
      name: "",
      categoryId: categoriesQuery.data?.[0]?.id ?? "",
      description: "",
      price: 0,
      available: true,
      preparationMinutes: undefined,
      sortOrder: 0,
    });
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (item: MenuItem) => {
    editForm.reset({
      name: item.name,
      categoryId: item.category.id,
      description: item.description ?? "",
      price: item.price,
      available: item.available,
      preparationMinutes: item.preparationMinutes ?? undefined,
      sortOrder: item.sortOrder,
    });
    setFormError(null);
    setEditing(item);
  };

  const submitCreate = (values: ItemCreateFormValues) => {
    setFormError(null);
    createItem.mutate(values, {
      onSuccess: () => setCreateOpen(false),
      onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not add menu item"),
    });
  };

  const submitEdit = (values: ItemEditFormValues) => {
    if (!editing) return;
    setFormError(null);
    updateItem.mutate(
      { id: editing.id, input: values },
      {
        onSuccess: () => setEditing(null),
        onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not save menu item"),
      },
    );
  };

  const toggleAvailable = (item: MenuItem) => {
    updateItem.mutate({ id: item.id, input: { available: !item.available } });
  };

  const remove = (item: MenuItem) => {
    if (!window.confirm(`Delete "${item.name}"? This can't be undone.`)) return;
    deleteItem.mutate(item.id, {
      onError: (error) => window.alert(error instanceof ApiError ? error.message : "Could not delete menu item"),
    });
  };

  if (itemsQuery.isLoading || categoriesQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search menu items…"
            className="pl-9"
            aria-label="Search menu items"
          />
        </div>
        <Select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {(categoriesQuery.data ?? []).map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        {canManage ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            Add item
          </Button>
        ) : null}
      </div>

      {itemsQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load menu items.</Card>
      ) : itemsQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">
          {canManage ? "No menu items yet — add your first item." : "No menu items yet."}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {itemsQuery.data?.map((item) => (
            <Card key={item.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{item.category.name}</p>
                </div>
                <Badge tone={item.available ? "success" : "neutral"}>
                  {item.available ? "available" : "unavailable"}
                </Badge>
              </div>
              {item.description ? (
                <p className="mt-2 line-clamp-2 text-xs text-ink-faint">{item.description}</p>
              ) : null}
              <p className="mt-2 text-sm font-medium tabular-nums text-ink">{formatMoney(item.price, currency)}</p>
              {item.preparationMinutes != null ? (
                <p className="mt-0.5 text-xs text-ink-faint">~{item.preparationMinutes} min prep</p>
              ) : null}
              {canManage ? (
                <div className="mt-auto flex items-center gap-2 pt-3">
                  <Button variant="ghost" size="sm" onClick={() => toggleAvailable(item)} disabled={updateItem.isPending}>
                    {item.available ? "Mark unavailable" : "Mark available"}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => openEdit(item)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => remove(item)} disabled={deleteItem.isPending} aria-label={`Delete ${item.name}`}>
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {/* Create */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add menu item">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Name" htmlFor="item-name" error={createForm.formState.errors.name?.message} required>
            <Input id="item-name" placeholder="e.g. Masala Chai" {...createForm.register("name")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category" htmlFor="item-category" error={createForm.formState.errors.categoryId?.message} required>
              <Select id="item-category" {...createForm.register("categoryId")}>
                {(categoriesQuery.data ?? []).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Price" htmlFor="item-price" error={createForm.formState.errors.price?.message} required>
              <Input
                id="item-price"
                type="number"
                min={0}
                placeholder="0"
                {...createForm.register("price", { setValueAs: (v) => (v === "" ? 0 : Number(v)) })}
              />
            </Field>
          </div>
          <Field label="Description" htmlFor="item-description" error={createForm.formState.errors.description?.message}>
            <Textarea id="item-description" rows={2} {...createForm.register("description")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Prep time (minutes)"
              htmlFor="item-prep"
              error={createForm.formState.errors.preparationMinutes?.message}
            >
              <Input
                id="item-prep"
                type="number"
                min={1}
                placeholder="e.g. 15"
                {...createForm.register("preparationMinutes", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
            <Field label="Sort order" htmlFor="item-sort" error={createForm.formState.errors.sortOrder?.message}>
              <Input
                id="item-sort"
                type="number"
                min={0}
                placeholder="0"
                {...createForm.register("sortOrder", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-4 w-4 accent-primary" {...createForm.register("available")} />
            Available to order
          </label>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createItem.isPending}>
              {createItem.isPending ? "Adding…" : "Add item"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit */}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={`Edit ${editing?.name ?? ""}`}>
        {editing ? (
          <form onSubmit={editForm.handleSubmit(submitEdit)} className="space-y-4" noValidate>
            <ErrorBanner message={formError} />
            <Field label="Name" htmlFor="edit-item-name" error={editForm.formState.errors.name?.message}>
              <Input id="edit-item-name" {...editForm.register("name")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="edit-item-category" error={editForm.formState.errors.categoryId?.message}>
                <Select id="edit-item-category" {...editForm.register("categoryId")}>
                  {(categoriesQuery.data ?? []).map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Price" htmlFor="edit-item-price" error={editForm.formState.errors.price?.message}>
                <Input
                  id="edit-item-price"
                  type="number"
                  min={0}
                  {...editForm.register("price", { setValueAs: (v) => (v === "" ? 0 : Number(v)) })}
                />
              </Field>
            </div>
            <Field label="Description" htmlFor="edit-item-description" error={editForm.formState.errors.description?.message}>
              <Textarea id="edit-item-description" rows={2} {...editForm.register("description")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Prep time (minutes)"
                htmlFor="edit-item-prep"
                error={editForm.formState.errors.preparationMinutes?.message}
              >
                <Input
                  id="edit-item-prep"
                  type="number"
                  min={1}
                  {...editForm.register("preparationMinutes", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
                />
              </Field>
              <Field label="Sort order" htmlFor="edit-item-sort" error={editForm.formState.errors.sortOrder?.message}>
                <Input
                  id="edit-item-sort"
                  type="number"
                  min={0}
                  {...editForm.register("sortOrder", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-primary" {...editForm.register("available")} />
              Available to order
            </label>
            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateItem.isPending}>
                {updateItem.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}

function MenuCategoriesTab() {
  const canManage = can("menu:manage");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<MenuCategory | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useMenuCategories();
  const createCategory = useCreateMenuCategory();
  const updateCategory = useUpdateMenuCategory();
  const deleteCategory = useDeleteMenuCategory();

  const createForm = useForm<CategoryCreateFormValues>({
    resolver: zodResolver(menuCategoryCreateSchema),
    defaultValues: { name: "", description: "", sortOrder: 0, active: true },
  });
  const editForm = useForm<CategoryEditFormValues>({
    resolver: zodResolver(menuCategoryUpdateSchema),
    defaultValues: { name: "", description: "", sortOrder: 0, active: true },
  });

  const openCreate = () => {
    createForm.reset({ name: "", description: "", sortOrder: 0, active: true });
    setFormError(null);
    setCreateOpen(true);
  };

  const openEdit = (category: MenuCategory) => {
    editForm.reset({
      name: category.name,
      description: category.description ?? "",
      sortOrder: category.sortOrder,
      active: category.active,
    });
    setFormError(null);
    setEditing(category);
  };

  const submitCreate = (values: CategoryCreateFormValues) => {
    setFormError(null);
    createCategory.mutate(values, {
      onSuccess: () => setCreateOpen(false),
      onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not add category"),
    });
  };

  const submitEdit = (values: CategoryEditFormValues) => {
    if (!editing) return;
    setFormError(null);
    updateCategory.mutate(
      { id: editing.id, input: values },
      {
        onSuccess: () => setEditing(null),
        onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not save category"),
      },
    );
  };

  const remove = (category: MenuCategory) => {
    if (!window.confirm(`Delete "${category.name}"?`)) return;
    deleteCategory.mutate(category.id, {
      onError: (error) => window.alert(error instanceof ApiError ? error.message : "Could not delete category"),
    });
  };

  if (categoriesQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-4">
      {canManage ? (
        <div className="flex justify-end">
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            Add category
          </Button>
        </div>
      ) : null}

      {categoriesQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">Couldn't load categories.</Card>
      ) : categoriesQuery.data?.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink-faint">No categories yet.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categoriesQuery.data?.map((category) => (
            <Card key={category.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{category.name}</p>
                {!category.active ? <Badge tone="neutral">inactive</Badge> : null}
              </div>
              {category.description ? (
                <p className="mt-1 text-xs text-ink-muted">{category.description}</p>
              ) : null}
              <p className="mt-2 text-xs text-ink-faint">
                {category.itemCount} item{category.itemCount === 1 ? "" : "s"}
              </p>
              {canManage ? (
                <div className="mt-auto flex items-center gap-2 pt-3">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(category)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => remove(category)} disabled={deleteCategory.isPending} aria-label={`Delete ${category.name}`}>
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {/* Create */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add category">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4" noValidate>
          <ErrorBanner message={formError} />
          <Field label="Name" htmlFor="cat-name" error={createForm.formState.errors.name?.message} required>
            <Input id="cat-name" placeholder="e.g. Beverages" {...createForm.register("name")} />
          </Field>
          <Field label="Description" htmlFor="cat-description" error={createForm.formState.errors.description?.message}>
            <Textarea id="cat-description" rows={2} {...createForm.register("description")} />
          </Field>
          <Field label="Sort order" htmlFor="cat-sort" error={createForm.formState.errors.sortOrder?.message}>
            <Input
              id="cat-sort"
              type="number"
              min={0}
              placeholder="0"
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
            <Field label="Name" htmlFor="edit-cat-name" error={editForm.formState.errors.name?.message}>
              <Input id="edit-cat-name" {...editForm.register("name")} />
            </Field>
            <Field label="Description" htmlFor="edit-cat-description" error={editForm.formState.errors.description?.message}>
              <Textarea id="edit-cat-description" rows={2} {...editForm.register("description")} />
            </Field>
            <Field label="Sort order" htmlFor="edit-cat-sort" error={editForm.formState.errors.sortOrder?.message}>
              <Input
                id="edit-cat-sort"
                type="number"
                min={0}
                {...editForm.register("sortOrder", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })}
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

export function MenuPage() {
  const [tab, setTab] = useState<TabId>("items");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Menu</h1>
        <p className="mt-1 text-sm text-ink-muted">
          What you serve, priced and organized into categories.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Menu sections"
        className="flex gap-1 rounded-lg border border-border bg-surface p-1"
      >
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              tab === id ? "bg-primary text-white" : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      {tab === "items" ? <MenuItemsTab /> : null}
      {tab === "categories" ? <MenuCategoriesTab /> : null}
    </div>
  );
}
