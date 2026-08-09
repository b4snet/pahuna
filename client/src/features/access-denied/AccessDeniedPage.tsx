import { Link } from "react-router";
import { ShieldX } from "lucide-react";
import { Card } from "../../components/ui/Card";

export function AccessDeniedPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm p-6 text-center">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-danger/10 text-danger">
          <ShieldX className="h-5 w-5" aria-hidden />
        </div>
        <h1 className="text-lg font-semibold tracking-tight">Access denied</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Your role does not include permission to view this page. If you think this is a mistake,
          contact a business owner or admin.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
        >
          Back to dashboard
        </Link>
      </Card>
    </div>
  );
}
