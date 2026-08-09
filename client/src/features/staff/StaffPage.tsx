import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, RefreshCw } from "lucide-react";
import {
  staffCreateSchema,
  type BusinessDetails,
  type RoleWithPermissions,
  type StaffCreateInput,
  type StaffMember,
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
import { Select } from "../../components/ui/Select";

interface StaffCreateResponse {
  staff: StaffMember;
  userCreated: boolean;
  temporaryPassword?: string;
}

interface BusinessResponse {
  data: BusinessDetails;
}
interface RolesResponse {
  data: RoleWithPermissions[];
}
interface StaffListResponse {
  data: StaffMember[];
}

function statusTone(status: string): "success" | "neutral" | "warning" {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "INACTIVE":
      return "neutral";
    default:
      return "warning";
  }
}

export function StaffPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const staffQuery = useQuery({
    queryKey: ["staff"],
    queryFn: () => api<StaffListResponse>("/staff").then((r) => r.data),
  });
  const businessQuery = useQuery({
    queryKey: ["business"],
    queryFn: () => api<BusinessResponse>("/business").then((r) => r.data),
  });
  const rolesQuery = useQuery({
    queryKey: ["roles"],
    queryFn: () => api<RolesResponse>("/roles").then((r) => r.data),
    enabled: can("roles:view"),
  });

  const canManage = can("staff:manage");
  const branches = businessQuery.data?.branches ?? [];
  const roles = rolesQuery.data ?? [];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<StaffCreateInput>({
    resolver: zodResolver(staffCreateSchema),
    defaultValues: { name: "", email: "", phone: "", roleId: "", branchId: "" },
  });

  const createStaff = useMutation({
    mutationFn: (values: StaffCreateInput) =>
      api<{ data: StaffCreateResponse }>("/staff", {
        method: "POST",
        body: JSON.stringify(values),
      }).then((r) => r.data),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      setFormError(null);
      reset();
      setTempPassword(result.temporaryPassword ?? null);
      setCreateOpen(false);
    },
    onError: (error) => {
      setFormError(error instanceof ApiError ? error.message : "Could not create staff member");
    },
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "ACTIVE" | "INACTIVE" }) =>
      api(`/staff/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["staff"] }),
  });

  if (staffQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Staff</h1>
          <p className="mt-1 text-sm text-ink-muted">
            People who can sign in and work in this business.
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden />
            Add staff
          </Button>
        ) : null}
      </div>

      {tempPassword ? (
        <div
          role="status"
          className="rounded-md border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-ink"
        >
          <p className="font-medium text-warning">Temporary password (development only)</p>
          <p className="mt-1">
            Share this with the new staff member — it won't be shown again. They can reset it after
            signing in.
          </p>
          <code className="mt-2 inline-block rounded bg-surface-muted px-2 py-1 font-mono text-sm">
            {tempPassword}
          </code>
        </div>
      ) : null}

      {staffQuery.isError ? (
        <Card className="p-6 text-center text-sm text-danger">
          Couldn't load staff.{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => staffQuery.refetch()}
          >
            <RefreshCw className="h-3 w-3" aria-hidden />
            Retry
          </button>
        </Card>
      ) : (
        <Card className="divide-y divide-border">
          {staffQuery.data?.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-faint">No staff members yet.</p>
          ) : null}
          {staffQuery.data?.map((member) => (
            <div key={member.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                {member.user.name
                  .split(" ")
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{member.user.name}</p>
                <p className="truncate text-xs text-ink-muted">
                  {member.user.email}
                  {member.branch ? ` · ${member.branch.name}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="neutral">{member.role.name}</Badge>
                <Badge tone={statusTone(member.status)}>{member.status.toLowerCase()}</Badge>
                {canManage && member.role.name !== "Owner" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={toggleStatus.isPending}
                    onClick={() =>
                      toggleStatus.mutate({
                        id: member.id,
                        status: member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                      })
                    }
                  >
                    {member.status === "ACTIVE" ? "Deactivate" : "Activate"}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </Card>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add staff member">
        <form
          onSubmit={handleSubmit((values) => createStaff.mutate(values))}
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

          <Field label="Full name" htmlFor="name" error={errors.name?.message} required>
            <Input id="name" autoComplete="off" placeholder="e.g. Ravi Sharma" {...register("name")} />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email?.message} required>
            <Input id="email" type="email" autoComplete="off" placeholder="person@business.com" {...register("email")} />
          </Field>
          <Field label="Phone" htmlFor="phone" error={errors.phone?.message}>
            <Input id="phone" autoComplete="off" placeholder="+91 90000 00000" {...register("phone")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Role" htmlFor="roleId" error={errors.roleId?.message} required>
              <Select id="roleId" {...register("roleId")}>
                <option value="">Select role…</option>
                {roles
                  .filter((role) => role.name !== "Owner")
                  .map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Branch" htmlFor="branchId" error={errors.branchId?.message}>
              <Select id="branchId" {...register("branchId")}>
                <option value="">No branch</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {roles.length === 0 ? (
            <p className="text-xs text-ink-faint">
              Role options are unavailable with your current permissions — ask an owner or admin to
              assign the role.
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating…" : "Add staff"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
