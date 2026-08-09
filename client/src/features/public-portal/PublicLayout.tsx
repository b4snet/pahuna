import { Outlet, Link } from "react-router";
import { Building2 } from "lucide-react";

export function PublicLayout() {
  return (
    <div className="min-h-dvh bg-background text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-white">
            <Building2 className="h-4 w-4" aria-hidden />
          </Link>
          <p className="truncate text-sm font-semibold tracking-tight">PAHUNA</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 pb-16">
        <Outlet />
      </main>
      <footer className="border-t border-border py-4">
        <p className="mx-auto max-w-3xl px-4 text-center text-xs text-ink-faint">
          Powered by PAHUNA · hospitality management
        </p>
      </footer>
    </div>
  );
}
