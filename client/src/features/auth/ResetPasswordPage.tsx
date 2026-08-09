import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useSearchParams } from "react-router";
import { resetPasswordSchema, type ResetPasswordInput } from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Spinner } from "../../components/ui/Spinner";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: searchParams.get("token") ?? "", newPassword: "" },
  });

  const onSubmit = async (values: ResetPasswordInput) => {
    setServerError(null);
    try {
      await api<{ ok: boolean }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setDone(true);
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : "Something went wrong");
    }
  };

  if (done) {
    return (
      <Card className="p-6 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Password updated</h1>
        <p className="mt-1 text-sm text-ink-muted">Your password has been changed successfully.</p>
        <Link
          to="/login"
          className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-strong"
        >
          Sign in
        </Link>
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight">Choose a new password</h1>
        <p className="mt-1 text-sm text-ink-muted">Use the reset link you received.</p>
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

        <Field label="Reset token" htmlFor="token" error={errors.token?.message} required>
          <Input
            id="token"
            autoComplete="off"
            placeholder="Paste the token from your email"
            {...register("token")}
          />
        </Field>

        <Field
          label="New password"
          htmlFor="newPassword"
          error={errors.newPassword?.message}
          hint="At least 8 characters"
          required
        >
          <Input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            placeholder="New password"
            {...register("newPassword")}
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Spinner /> : null}
          Update password
        </Button>
      </form>
    </Card>
  );
}
