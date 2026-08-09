import { Link } from "react-router";
import { Card } from "../../components/ui/Card";

export function NotFoundPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm p-6 text-center">
        <p className="text-3xl font-semibold text-primary">404</p>
        <h1 className="mt-2 text-lg font-medium text-ink">Page not found</h1>
        <p className="mt-1 text-sm text-ink-muted">
          The page you are looking for does not exist.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Back to home
        </Link>
      </Card>
    </div>
  );
}
