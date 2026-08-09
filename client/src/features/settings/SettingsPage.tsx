import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, Check, Pencil, Plus, RefreshCw, UserRoundCog } from "lucide-react";
import {
  branchCreateSchema,
  type Branch,
  type BusinessDetails,
} from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { useAuthStore } from "../../lib/auth-store";
import { can } from "../../lib/permissions";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { PageLoader } from "../../components/ui/Spinner";
import { Select } from "../../components/ui/Select";

interface BusinessResponse {
  data: BusinessDetails;
}

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD"];
const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "America/New_York",
  "Europe/London",
  "UTC",
];

const businessFormSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().max(30),
  email: z.email().max(200).or(z.literal("")),
  address: z.string().max(300),
  website: z.string().max(200),
  currency: z.string().length(3).toUpperCase(),
  timezone: z.string().min(1).max(60),
});

type BusinessFormValues = z.input<typeof businessFormSchema>;
type BranchFormValues = z.input<typeof branchCreateSchema>;

interface BranchModalState {
  mode: "create" | "edit";
  branch?: Branch;
}

function BranchModal({
  open,
  state,
  onClose,
  onSave,
  saving,
  error,
}: {
  open: boolean;
  state: BranchModalState | null;
  onClose: () => void;
  onSave: (values: BranchFormValues) => void;
  saving: boolean;
  error: string | null;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BranchFormValues>({
    resolver: zodResolver(branchCreateSchema),
    defaultValues: { name: "", address: "", phone: "" },
  });

  useEffect(() => {
    if (open) {
      reset({
        name: state?.branch?.name ?? "",
        address: state?.branch?.address ?? "",
        phone: state?.branch?.phone ?? "",
      });
    }
  }, [open, state, reset]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={state?.mode === "edit" ? "Edit branch" : "Add branch"}
    >
      <form onSubmit={handleSubmit(onSave)} className="space-y-4" noValidate>
        {error ? (
          <div
            role="alert"
            className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger"
          >
            {error}
          </div>
        ) : null}
        <Field label="Branch name" htmlFor="branch-name" error={errors.name?.message} required>
          <Input id="branch-name" autoComplete="off" placeholder="e.g. MG Road Outlet" {...register("name")} />
        </Field>
        <Field label="Address" htmlFor="branch-address" error={errors.address?.message}>
          <Input id="branch-address" autoComplete="off" placeholder="Street, city" {...register("address")} />
        </Field>
        <Field label="Phone" htmlFor="branch-phone" error={errors.phone?.message}>
          <Input id="branch-phone" autoComplete="off" placeholder="+91 90000 00000" {...register("phone")} />
        </Field>
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : state?.mode === "edit" ? "Save changes" : "Add branch"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const session = useAuthStore((s) => s.session);
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [branchModal, setBranchModal] = useState<BranchModalState | null>(null);
  const [branchError, setBranchError] = useState<string | null>(null);

  const canManageSettings = can("settings:manage");
  const canManageBranches = can("branches:manage");

  const businessQuery = useQuery({
    queryKey: ["business"],
    queryFn: () => api<BusinessResponse>("/business").then((r) => r.data),
  });

  const business = businessQuery.data;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<BusinessFormValues>({
    resolver: zodResolver(businessFormSchema),
    values: business
      ? {
          name: business.name,
          phone: business.phone ?? "",
          email: business.email ?? "",
          address: business.address ?? "",
          website: business.website ?? "",
          currency: business.currency,
          timezone: business.timezone,
        }
      : undefined,
  });

  const saveBusiness = useMutation({
    mutationFn: (values: BusinessFormValues) =>
      api<BusinessResponse>("/business", {
        method: "PATCH",
        body: JSON.stringify({
          name: values.name,
          phone: values.phone || null,
          email: values.email || null,
          address: values.address || null,
          website: values.website || null,
          currency: values.currency,
          timezone: values.timezone,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["business"] });
      setFormError(null);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    },
    onError: (error) => {
      setFormError(error instanceof ApiError ? error.message : "Could not save changes");
    },
  });

  const saveBranch = useMutation({
    mutationFn: (values: BranchFormValues) => {
      const id = branchModal?.mode === "edit" ? branchModal.branch?.id : undefined;
      return api(id ? `/business/branches/${id}` : "/business/branches", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(values),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["business"] });
      setBranchModal(null);
      setBranchError(null);
    },
    onError: (error) => {
      setBranchError(error instanceof ApiError ? error.message : "Could not save branch");
    },
  });

  const toggleBranch = useMutation({
    mutationFn: (branch: Branch) =>
      api(`/business/branches/${branch.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !branch.active }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["business"] }),
  });

  if (businessQuery.isLoading) return <PageLoader />;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">Your business profile, branches and account.</p>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
          Business profile
        </h2>
        {businessQuery.isError ? (
          <Card className="p-6 text-center text-sm text-danger">
            Couldn't load settings.{" "}
            <button
              type="button"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              onClick={() => businessQuery.refetch()}
            >
              <RefreshCw className="h-3 w-3" aria-hidden />
              Retry
            </button>
          </Card>
        ) : (
          <Card className="p-5">
            {!canManageSettings ? (
              <p className="mb-4 rounded-md bg-surface-muted px-3 py-2 text-xs text-ink-muted">
                You can view these settings. Contact an owner or admin to make changes.
              </p>
            ) : null}
            <form
              onSubmit={handleSubmit((values) => saveBusiness.mutate(values))}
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
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Business name" htmlFor="b-name" error={errors.name?.message} required>
                  <Input id="b-name" autoComplete="off" disabled={!canManageSettings} {...register("name")} />
                </Field>
                <Field label="Currency" htmlFor="b-currency" error={errors.currency?.message}>
                  <Select id="b-currency" disabled={!canManageSettings} {...register("currency")}>
                    {CURRENCIES.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Phone" htmlFor="b-phone" error={errors.phone?.message}>
                  <Input id="b-phone" autoComplete="off" disabled={!canManageSettings} {...register("phone")} />
                </Field>
                <Field label="Email" htmlFor="b-email" error={errors.email?.message}>
                  <Input id="b-email" type="email" autoComplete="off" disabled={!canManageSettings} {...register("email")} />
                </Field>
                <Field label="Address" htmlFor="b-address" error={errors.address?.message} className="sm:col-span-2">
                  <Input id="b-address" autoComplete="off" disabled={!canManageSettings} {...register("address")} />
                </Field>
                <Field label="Website" htmlFor="b-website" error={errors.website?.message} className="sm:col-span-2">
                  <Input id="b-website" autoComplete="off" placeholder="https://…" disabled={!canManageSettings} {...register("website")} />
                </Field>
                <Field label="Timezone" htmlFor="b-timezone" error={errors.timezone?.message}>
                  <Select id="b-timezone" disabled={!canManageSettings} {...register("timezone")}>
                    {TIMEZONES.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              {canManageSettings ? (
                <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
                  {saved ? (
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
                      <Check className="h-4 w-4" aria-hidden />
                      Saved
                    </span>
                  ) : null}
                  <Button type="submit" disabled={isSubmitting || !isDirty}>
                    {isSubmitting ? "Saving…" : "Save changes"}
                  </Button>
                </div>
              ) : null}
            </form>
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">Branches</h2>
          {canManageBranches ? (
            <Button size="sm" variant="secondary" onClick={() => setBranchModal({ mode: "create" })}>
              <Plus className="h-4 w-4" aria-hidden />
              Add branch
            </Button>
          ) : null}
        </div>
        <Card className="divide-y divide-border">
          {business?.branches.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-faint">No branches yet.</p>
          ) : null}
          {business?.branches.map((branch) => (
            <div key={branch.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                <Building2 className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{branch.name}</p>
                <p className="truncate text-xs text-ink-muted">
                  {branch.address ?? "No address"}
                  {branch.phone ? ` · ${branch.phone}` : ""}
                </p>
              </div>
              <Badge tone={branch.active ? "success" : "neutral"}>
                {branch.active ? "active" : "inactive"}
              </Badge>
              {canManageBranches ? (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setBranchModal({ mode: "edit", branch })}
                    aria-label={`Edit ${branch.name}`}
                  >
                    <Pencil className="h-4 w-4" aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={toggleBranch.isPending}
                    onClick={() => toggleBranch.mutate(branch)}
                  >
                    {branch.active ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">Account</h2>
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
              {session?.user.name
                .split(" ")
                .map((part) => part[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{session?.user.name}</p>
              <p className="truncate text-xs text-ink-muted">
                {session?.user.email}
                {session?.branch ? ` · ${session.branch.name}` : ""}
              </p>
            </div>
            <Badge tone="neutral">{session?.role.name}</Badge>
            <UserRoundCog className="h-4 w-4 text-ink-faint" aria-hidden />
          </div>
          <p className="mt-4 rounded-md bg-surface-muted px-3 py-2 text-xs text-ink-muted">
            Profile and password changes will be available in a later update.
          </p>
        </Card>
      </section>

      <BranchModal
        open={branchModal !== null}
        state={branchModal}
        onClose={() => {
          setBranchModal(null);
          setBranchError(null);
        }}
        onSave={(values) => saveBranch.mutate(values)}
        saving={saveBranch.isPending}
        error={branchError}
      />
    </div>
  );
}
