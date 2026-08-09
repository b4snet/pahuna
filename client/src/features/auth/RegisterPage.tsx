import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "react-router";
import { BUSINESS_TYPES, registerSchema, type AuthResponse, type RegisterInput } from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { useAuthStore } from "../../lib/auth-store";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Spinner } from "../../components/ui/Spinner";

export function RegisterPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      businessName: "",
      businessType: "RESTAURANT",
    },
  });

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    try {
      const response = await api<AuthResponse>("/auth/register", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setAuth(response);
      navigate("/onboarding", { replace: true });
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : "Something went wrong");
    }
  };

  return (
    <Card className="p-6">
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight">Create your business</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Set up your workspace — you can adjust everything later.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError ? (
          <div
            role="alert"
            className="rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger"
          >
            {serverError}
          </div>
        ) : null}

        <Field label="Your name" htmlFor="name" error={errors.name?.message} required>
          <Input id="name" autoComplete="name" placeholder="e.g. Ananya Rao" {...register("name")} />
        </Field>

        <Field label="Email" htmlFor="email" error={errors.email?.message} required>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@business.com"
            {...register("email")}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          hint="At least 8 characters"
          required
        >
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="Create a password"
            {...register("password")}
          />
        </Field>

        <Field label="Business name" htmlFor="businessName" error={errors.businessName?.message} required>
          <Input
            id="businessName"
            placeholder="e.g. Azure Banquets"
            {...register("businessName")}
          />
        </Field>

        <Field label="Business type" htmlFor="businessType" error={errors.businessType?.message} required>
          <Select id="businessType" {...register("businessType")}>
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>
                {type
                  .toLowerCase()
                  .split("_")
                  .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                  .join(" ")}
              </option>
            ))}
          </Select>
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Spinner /> : null}
          Create workspace
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-ink-muted">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
