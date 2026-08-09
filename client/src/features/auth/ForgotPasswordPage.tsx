import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "react-router";
import { requestPasswordResetSchema, type RequestPasswordResetInput } from "@pahuna/shared";
import { api, ApiError } from "../../lib/api";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { Spinner } from "../../components/ui/Spinner";

interface ResetRequestResponse {
  ok: boolean;
  resetToken?: string;
}

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RequestPasswordResetInput>({
    resolver: zodResolver(requestPasswordResetSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: RequestPasswordResetInput) => {
    setServerError(null);
    setDevToken(null);
    try {
      const response = await api<ResetRequestResponse>("/auth/request-password-reset", {
        method: "POST",
        body: JSON.stringify(values),
      });
      if (response.resetToken) {
        navigate(`/reset-password?token=${encodeURIComponent(response.resetToken)}`, { replace: true });
      } else {
        setDevToken("sent");
      }
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : "Something went wrong");
    }
  };

  return (
    <Card className="p-6">
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight">Reset password</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Enter your account email and we'll send you a reset link.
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

        {devToken ? (
          <div
            role="status"
            className="rounded-md border border-success/20 bg-success/5 px-3 py-2 text-sm text-success"
          >
            If an account exists for that email, a reset link has been sent.
          </div>
        ) : null}

        <Field label="Email" htmlFor="email" error={errors.email?.message} required>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@business.com"
            {...register("email")}
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Spinner /> : null}
          Send reset link
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-ink-muted">
        Remembered it?{" "}
        <Link to="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
