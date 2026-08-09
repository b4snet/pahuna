import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router";
import {
  BUSINESS_TYPES,
  RESOURCE_TYPES,
  onboardingSchema,
  type AuthSessionUser,
  type OnboardingInput,
} from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { useAuthStore } from "../../lib/auth-store";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Checkbox } from "../../components/ui/Checkbox";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Spinner } from "../../components/ui/Spinner";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "../../lib/utils";

type OnboardingFormInput = z.input<typeof onboardingSchema>;

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD"];
const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "Europe/Paris", "America/New_York", "America/Los_Angeles"];

const STEPS = ["Business", "Branch", "Modules", "Resources"];

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function OnboardingPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const session = useAuthStore((s) => s.session);
  const [step, setStep] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    trigger,
    control,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormInput, any, OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      business: {
        name: session?.business.name ?? "",
        businessType: session?.business.businessType as OnboardingInput["business"]["businessType"],
        phone: "",
        email: session?.user.email ?? "",
        address: "",
        currency: "INR",
        timezone: "Asia/Kolkata",
      },
      branch: { name: "Main Branch", address: "", phone: "" },
      modules: { venue: true, restaurant: false, hotel: false },
      resources: [],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "resources" });

  const STEP_FIELDS: Record<number, (keyof OnboardingFormInput)[]> = {
    0: ["business"],
    1: ["branch"],
    2: ["modules"],
    3: ["resources"],
  };

  const next = async () => {
    setServerError(null);
    if (step === STEPS.length - 1) {
      // Final step — full validation, then submit.
      await handleSubmit(onSubmit)();
      return;
    }
    const valid = await trigger(STEP_FIELDS[step] as (keyof OnboardingFormInput)[]);
    if (valid) setStep((s) => s + 1);
  };

  const back = () => setStep((s) => Math.max(0, s - 1));

  const onSubmit = async (values: OnboardingInput) => {
    setServerError(null);
    try {
      await api<{ data: unknown }>("/onboarding", {
        method: "POST",
        body: JSON.stringify(values),
      });
      const fresh = await api<{ data: AuthSessionUser }>("/auth/me");
      setSession(fresh.data);
      navigate("/", { replace: true });
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : "Something went wrong");
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Set up your workspace</h1>
        <p className="mt-1 text-sm text-ink-muted">
          A few details to get {session?.business.name ?? "your business"} ready.
        </p>
      </div>

      {/* Step indicator */}
      <ol className="flex items-center gap-1" aria-label="Setup progress">
        {STEPS.map((label, index) => (
          <li key={label} className="flex flex-1 flex-col gap-1">
            <div className="h-1 rounded-full bg-surface-muted">
              <div
                className={cn(
                  "h-1 rounded-full transition-all",
                  index < step ? "w-full bg-success" : index === step ? "w-full bg-primary" : "w-0",
                )}
              />
            </div>
            <span
              className={cn(
                "text-[11px] font-medium",
                index === step ? "text-primary" : index < step ? "text-success" : "text-ink-faint",
              )}
            >
              {label}
            </span>
          </li>
        ))}
      </ol>

      <Card className="p-6">
        {serverError ? (
          <div
            role="alert"
            className="mb-4 rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger"
          >
            {serverError}
          </div>
        ) : null}

        {step === 0 ? (
          <div className="space-y-4">
            <Field label="Business name" htmlFor="business.name" error={errors.business?.name?.message} required>
              <Input id="business.name" placeholder="e.g. Azure Banquets" {...register("business.name")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Business type"
                htmlFor="business.businessType"
                error={errors.business?.businessType?.message}
              >
                <Select id="business.businessType" {...register("business.businessType")}>
                  {BUSINESS_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {titleCase(type)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Currency" htmlFor="business.currency" error={errors.business?.currency?.message}>
                <Select id="business.currency" {...register("business.currency")}>
                  {CURRENCIES.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Business email" htmlFor="business.email" error={errors.business?.email?.message}>
              <Input id="business.email" type="email" placeholder="hello@business.com" {...register("business.email")} />
            </Field>
            <Field label="Business phone" htmlFor="business.phone" error={errors.business?.phone?.message}>
              <Input id="business.phone" placeholder="+91 90000 00000" {...register("business.phone")} />
            </Field>
            <Field label="Address" htmlFor="business.address" error={errors.business?.address?.message}>
              <Input id="business.address" placeholder="Street, city, region" {...register("business.address")} />
            </Field>
            <Field label="Timezone" htmlFor="business.timezone" error={errors.business?.timezone?.message}>
              <Select id="business.timezone" {...register("business.timezone")}>
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz.replace("_", " ")}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <Field label="Branch name" htmlFor="branch.name" error={errors.branch?.name?.message} required>
              <Input id="branch.name" placeholder="e.g. Main Branch" {...register("branch.name")} />
            </Field>
            <Field label="Branch address" htmlFor="branch.address" error={errors.branch?.address?.message}>
              <Input id="branch.address" placeholder="Street, city, region" {...register("branch.address")} />
            </Field>
            <Field label="Branch phone" htmlFor="branch.phone" error={errors.branch?.phone?.message}>
              <Input id="branch.phone" placeholder="+91 90000 00000" {...register("branch.phone")} />
            </Field>
          </div>
        ) : null}

        {step === 2 ? (
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-ink">Modules to enable</legend>
            <p className="text-xs text-ink-faint">
              You can enable or disable these at any time from settings.
            </p>
            {(
              [
                ["venue", "Venue & events", "Party palaces, banquet halls, event venues"],
                ["restaurant", "Restaurant / cafe", "Tables, orders, menu and kitchen workflow"],
                ["hotel", "Hotel", "Rooms, reservations, guests, housekeeping"],
              ] as const
            ).map(([key, label, hint]) => (
              <label
                key={key}
                className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-surface-muted/50 p-3"
              >
                <Checkbox className="mt-0.5" {...register(`modules.${key}`)} />
                <span>
                  <span className="block text-sm font-medium text-ink">{label}</span>
                  <span className="block text-xs text-ink-muted">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium text-ink">Resources</p>
              <p className="text-xs text-ink-faint">
                Optional — halls, lawns, rooms or tables you take bookings for. Add some later too.
              </p>
            </div>

            {fields.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-ink-faint">
                No resources yet.
              </p>
            ) : null}

            <div className="space-y-3">
              {fields.map((field, index) => (
                <div
                  key={field.id}
                  className="space-y-3 rounded-md border border-border bg-surface-muted/50 p-3"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Name" error={errors.resources?.[index]?.name?.message} required>
                      <Input placeholder="e.g. Palm Court" {...register(`resources.${index}.name`)} />
                    </Field>
                    <Field label="Type" error={errors.resources?.[index]?.type?.message} required>
                      <Select {...register(`resources.${index}.type`)}>
                        {RESOURCE_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {titleCase(type)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Capacity" error={errors.resources?.[index]?.capacity?.message}>
                      <Input
                        type="number"
                        min={1}
                        placeholder="e.g. 250"
                        {...register(`resources.${index}.capacity`, { valueAsNumber: true })}
                      />
                    </Field>
                    <Field label="Base rate / hr" error={errors.resources?.[index]?.baseRate?.message}>
                      <Input
                        type="number"
                        min={0}
                        placeholder="e.g. 15000"
                        {...register(`resources.${index}.baseRate`, { valueAsNumber: true })}
                      />
                    </Field>
                  </div>
                  <Field label="Description" error={errors.resources?.[index]?.description?.message}>
                    <Input placeholder="Optional details" {...register(`resources.${index}.description`)} />
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(index)}
                    className="text-danger hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                    Remove
                  </Button>
                </div>
              ))}
            </div>

            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                append({ type: "HALL", name: "", capacity: undefined, baseRate: undefined, description: "" })
              }
            >
              <Plus className="h-4 w-4" aria-hidden />
              Add resource
            </Button>

            {errors.resources?.root?.message ? (
              <p className="text-xs text-danger" role="alert">
                {errors.resources.root.message}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={back} disabled={step === 0 || isSubmitting}>
            Back
          </Button>
          <Button type="button" onClick={next} disabled={isSubmitting}>
            {isSubmitting ? <Spinner /> : null}
            {step === STEPS.length - 1 ? "Complete setup" : "Continue"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
