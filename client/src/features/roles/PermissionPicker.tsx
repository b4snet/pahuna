import { useState } from "react";
import { Checkbox } from "../../components/ui/Checkbox";
import { PERMISSION_MODULES } from "../../lib/permissions";
import { cn } from "../../lib/utils";

export interface PermissionPickerProps {
  selected: string[];
  onChange: (keys: string[]) => void;
  disabled?: boolean;
}

export function PermissionPicker({ selected, onChange, disabled }: PermissionPickerProps) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const allKeys = PERMISSION_MODULES.flatMap((module) => module.permissions.map((p) => p.key));
  const allSelected = allKeys.length > 0 && allKeys.every((key) => selected.includes(key));

  const toggleKey = (key: string) => {
    onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  };

  const toggleModule = (moduleKeys: string[]) => {
    const allInModule = moduleKeys.every((key) => selected.includes(key));
    const without = selected.filter((key) => !moduleKeys.includes(key));
    onChange(allInModule ? without : [...without, ...moduleKeys]);
  };

  const toggleAll = () => {
    onChange(allSelected ? [] : allKeys);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink">
          Permissions <span className="text-ink-faint">({selected.length})</span>
        </p>
        <button
          type="button"
          className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
          onClick={toggleAll}
          disabled={disabled}
        >
          {allSelected ? "Clear all" : "Select all"}
        </button>
      </div>

      <div className="max-h-72 space-y-2 overflow-y-auto rounded-md border border-border p-2">
        {PERMISSION_MODULES.map((module) => {
          const moduleKeys = module.permissions.map((p) => p.key);
          const moduleSelected = moduleKeys.every((key) => selected.includes(key));
          const someSelected = moduleKeys.some((key) => selected.includes(key));
          const isCollapsed = collapsed[module.module];

          return (
            <div key={module.module} className="rounded-md bg-surface-muted/50">
              <div className="flex items-center gap-2 px-2 py-1.5">
                <Checkbox
                  checked={moduleSelected}
                  ref={(node: HTMLInputElement | null) => {
                    if (node && !moduleSelected) node.indeterminate = someSelected;
                  }}
                  disabled={disabled}
                  onChange={() => toggleModule(moduleKeys)}
                  aria-label={`All ${module.module} permissions`}
                />
                <button
                  type="button"
                  onClick={() => setCollapsed((c) => ({ ...c, [module.module]: !c[module.module] }))}
                  className="flex-1 text-left text-sm font-medium capitalize text-ink hover:underline"
                >
                  {module.module}
                </button>
                <span className="text-xs text-ink-faint">
                  {module.permissions.filter((p) => selected.includes(p.key)).length}/
                  {module.permissions.length}
                </span>
              </div>

              {!isCollapsed ? (
                <div className="grid gap-1 px-2 pb-2 sm:grid-cols-2">
                  {module.permissions.map((permission) => (
                    <label
                      key={permission.key}
                      className={cn(
                        "flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 hover:bg-surface",
                        disabled && "cursor-not-allowed opacity-60",
                      )}
                    >
                      <Checkbox
                        className="mt-0.5"
                        checked={selected.includes(permission.key)}
                        disabled={disabled}
                        onChange={() => toggleKey(permission.key)}
                      />
                      <span>
                        <span className="block text-sm text-ink">{permission.name}</span>
                        {permission.description ? (
                          <span className="block text-xs text-ink-faint">{permission.description}</span>
                        ) : null}
                      </span>
                    </label>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
