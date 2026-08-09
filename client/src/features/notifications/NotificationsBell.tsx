import { useState } from "react";
import { useNavigate } from "react-router";
import { Bell } from "lucide-react";
import type { NotificationItem } from "@pahuna/shared";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import { NotificationList } from "./NotificationList";
import { useMarkAllRead, useMarkRead, useNotifications, useUnreadCount } from "./useNotifications";

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const notifications = useNotifications();
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();

  const unreadCount = unread.data ?? 0;

  const openNotification = (item: NotificationItem) => {
    if (!item.read) markRead.mutate(item.id);
    setOpen(false);
    const to = typeof item.data?.to === "string" ? item.data.to : null;
    if (to) navigate(to);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
      >
        <Bell className="h-5 w-5" aria-hidden />
        {unreadCount > 0 ? (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <div className="fixed inset-0 z-30 lg:hidden" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="dialog"
            aria-label="Notifications"
            className={cn(
              "fixed inset-x-0 bottom-0 z-40 flex max-h-[75dvh] flex-col overflow-hidden rounded-t-lg border border-border bg-surface shadow-xl",
              "lg:absolute lg:inset-auto lg:bottom-auto lg:right-0 lg:top-12 lg:max-h-96 lg:w-96 lg:rounded-lg",
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold tracking-tight">Notifications</h2>
              <div className="flex items-center gap-1">
                {unreadCount > 0 ? (
                  <Button variant="ghost" size="sm" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
                    Mark all read
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    navigate("/notifications");
                  }}
                >
                  View all
                </Button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NotificationList
                items={notifications.data ?? []}
                loading={notifications.isLoading}
                onOpen={openNotification}
              />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
