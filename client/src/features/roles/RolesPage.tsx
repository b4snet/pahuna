import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, Pencil, Plus, RefreshCw } from "lucide-react";
import {
  roleCreateSchema,
  type RoleWithPermissions,
} from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { can } from "../../lib/permissions";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { PageLoader } from "../../components/ui/Spinner";
import { Textarea } from "../../components/ui/Textarea";
import { PermissionPicker } from "./PermissionPicker";

interface RolesResponse {
  data: RoleWithPermissions[];
}

interface RoleFormValues {
  name: string;
  description?: string;
}

export function RolesPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<RoleWithPermissions | null>(null);
  const [draftPermissions, setDraftPermissions] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const rolesQuery = useQuery({
    queryKey: ["roles"],
    queryFn: () => api<RolesResponse>("/roles").then((r) => r.data),
  });

  const canManage = can("roles:manage");

  const createForm = useForm<RoleFormValues>({
    resolver: zodResolver(roleCreateSchema),
    defaultValues: { name: "", description: "" },
  });

  const editForm = useForm<RoleFormValues>({
    resolver: zodResolver(roleCreateSchema),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["roles"] });

  const createRole = useMutation({
    mutationFn: (values: RoleFormValues & { permissions: string[] }) =>
      api<{ data: unknown }>("/roles", {
        method: "POST",
        body: JSON.stringify(values),
      }).then((r) => r.data),
    onSuccess: () => {
      invalidate();
      setCreateOpen(false);
      createForm.reset({ name: "", description: "" });
      setDraftPermissions([]);
      setFormError(null);
    },
    onError: (error) => {
      setFormError(error instanceof ApiError ? error.message : "Could not create role");
    },
  });

  const saveRole = useMutation({
    mutationFn: async (role: RoleWithPermissions) => {
      if (!role.isSystem) {
        await api(`/roles/${role.id}`, {
          method: "PATCH",
          body: JSON.stringify(editForm.getValues()),
        });
      }
      await api(`/roles/${role.id}/permissions`, {
        method: "PUT",
        body: JSON.stringify({ permissionKeys: draftPermissions }),
      });
    },
    onSuccess: () => {
      invalidate();
      setEditing(null);
      setFormError(null);
    },
    onError: (error) => {
      setFormError(error instanceof ApiError ? error.message : "Could not save role");
    },
  });

  const openEdit = (role: RoleWithPermissions) => {
    setEditing(role);
    setDraftPermissions(role.permissionKeys);
    editForm.reset({ name: role.name, description: role.description ?? "" });
    setFormError(null);
  };

  if (rolesQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Roles &amp; permissions</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Control what each role can do. Permissions apply everywhere in the app.
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden />
            New role
          </Button>
        ) : null}
      </div>

      {rolesQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          Couldn't load roles.{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => rolesQuery.refetch()}
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rolesQuery.data?.map((role) => (
            <Card key={role.id} className="flex flex-col p-4">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-ink">{role.name}</p>
                {role.isSystem ? (
                  <Badge tone="info">system</Badge>
                ) : (
                  <Badge tone="neutral">custom</Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                {role.description || "No description"}
              </p>
              <div className="mt-3 flex items-center gap-3 text-xs text-ink-faint">
                <span>{role.permissionKeys.length} permissions</span>
                <span>{role.memberCount} member{role.memberCount === 1 ? "" : "s"}</span>
              </div>
              <div className="mt-auto pt-3">
                {role.name === "Owner" ? (
                  <p className="inline-flex items-center gap-1 text-xs text-ink-faint">
                    <Lock className="h-3 w-3" aria-hidden />
                    Fixed super-admin role
                  </p>
                ) : canManage ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openEdit(role)}
                    disabled={saveRole.isPending}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    Edit
                  </Button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create role */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New role">
        <form
          onSubmit={createForm.handleSubmit((values) =>
            createRole.mutate({ ...values, permissions: draftPermissions }),
          )}
          className="space-y-4"
          noValidate
        >
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger"
            >
              {formError}
            </div>
          ) : null}

          <Field label="Role name" htmlFor="new-name" error={createForm.formState.errors.name?.message} required>
            <Input id="new-name" placeholder="e.g. Event Coordinator" {...createForm.register("name")} />
          </Field>
          <Field label="Description" htmlFor="new-description" error={createForm.formState.errors.description?.message}>
            <Textarea id="new-description" rows={2} placeholder="What does this role do?" {...createForm.register("description")} />
          </Field>

          <PermissionPicker selected={draftPermissions} onChange={setDraftPermissions} />

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createRole.isPending}>
              {createRole.isPending ? "Creating…" : "Create role"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit role */}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={`Edit ${editing?.name ?? ""}`}>
        {editing ? (
          <form
            onSubmit={editForm.handleSubmit(() => saveRole.mutate(editing))}
            className="space-y-4"
            noValidate
          >
            {formError ? (
              <div
                role="alert"
                className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger"
              >
                {formError}
              </div>
            ) : null}

            {!editing.isSystem ? (
              <>
                <Field label="Role name" htmlFor="edit-name" error={editForm.formState.errors.name?.message} required>
                  <Input id="edit-name" {...editForm.register("name")} />
                </Field>
                <Field label="Description" htmlFor="edit-description" error={editForm.formState.errors.description?.message}>
                  <Textarea id="edit-description" rows={2} {...editForm.register("description")} />
                </Field>
              </>
            ) : (
              <p className="text-xs text-ink-faint">
                System role names are fixed, but you can adjust its permissions below.
              </p>
            )}

            <PermissionPicker selected={draftPermissions} onChange={setDraftPermissions} />

            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveRole.isPending}>
                {saveRole.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
