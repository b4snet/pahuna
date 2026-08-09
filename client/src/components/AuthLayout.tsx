import { Outlet, Link } from "react-router";
import { Building2 } from "lucide-react";

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/" className="mb-8 flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-white">
          <Building2 className="h-5 w-5" aria-hidden />
        </span>
        <span className="leading-tight">
          <span className="block text-lg font-semibold tracking-tight">PAHUNA</span>
          <span className="block text-[11px] text-ink-muted">Hospitality management</span>
        </span>
      </Link>
      <div className="w-full max-w-sm">
        <Outlet />
      </div>
      <p className="mt-8 text-center text-xs text-ink-faint">
        PAHUNA · management software for hospitality businesses
      </p>
    </div>
  );
}
