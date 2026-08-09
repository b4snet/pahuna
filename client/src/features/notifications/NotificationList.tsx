import type { NotificationItem } from "@pahuna/shared";
import { BellOff } from "lucide-react";
import { cn, formatRelativeTime } from "../../lib/utils";

interface NotificationListProps {
  items: NotificationItem[];
  loading: boolean;
  onOpen: (item: NotificationItem) => void;
  emptyLabel?: string;
}

export function NotificationList({
  items,
  loading,
  onOpen,
  emptyLabel = "You're all caught up.",
}: NotificationListProps) {
  if (loading) {
    return <p className="px-6 py-8 text-center text-sm text-ink-muted">Loading…</p>;
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
        <BellOff className="h-6 w-6 text-ink-faint" aria-hidden />
        <p className="text-sm text-ink-muted">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted"
          >
            <span
              className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", item.read ? "bg-border" : "bg-primary")}
              aria-hidden
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span
                  className={cn("truncate text-sm", item.read ? "font-medium text-ink-muted" : "font-semibold text-ink")}
                >
                  {item.title}
                </span>
                <span className="shrink-0 text-[11px] text-ink-faint">{formatRelativeTime(item.createdAt)}</span>
              </span>
              {item.body ? <span className="mt-0.5 block text-xs text-ink-muted">{item.body}</span> : null}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
