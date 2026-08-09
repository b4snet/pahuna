import { useState } from "react";
import { FolderOpen, Package, Sparkles } from "lucide-react";
import { cn } from "../../lib/utils";
import { CategoriesTab } from "./CategoriesTab";
import { PackagesTab } from "./PackagesTab";
import { ServicesTab } from "./ServicesTab";

type TabId = "services" | "packages" | "categories";

const TABS: { id: TabId; label: string; icon: typeof Package }[] = [
  { id: "services", label: "Services", icon: Sparkles },
  { id: "packages", label: "Packages", icon: Package },
  { id: "categories", label: "Categories", icon: FolderOpen },
];

export function CatalogPage() {
  const [tab, setTab] = useState<TabId>("services");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Catalog</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Services you sell and packages that bundle them.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Catalog sections"
        className="flex gap-1 rounded-lg border border-border bg-surface p-1"
      >
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              tab === id ? "bg-primary text-white" : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      {tab === "services" ? <ServicesTab /> : null}
      {tab === "packages" ? <PackagesTab /> : null}
      {tab === "categories" ? <CategoriesTab /> : null}
    </div>
  );
}
