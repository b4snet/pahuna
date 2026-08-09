import { useNavigate } from "react-router";
import type { NotificationItem } from "@pahuna/shared";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { PageLoader } from "../../components/ui/Spinner";
import { NotificationList } from "./NotificationList";
import { useMarkAllRead, useMarkRead, useNotifications, useUnreadCount } from "./useNotifications";

export function NotificationsPage() {
  const navigate = useNavigate();
  const notifications = useNotifications();
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();

  const openNotification = (item: NotificationItem) => {
    if (!item.read) markRead.mutate(item.id);
    const to = typeof item.data?.to === "string" ? item.data.to : null;
    if (to) navigate(to);
  };

  if (notifications.isLoading) return <PageLoader />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-ink-muted">Activity in your workspace.</p>
        </div>
        {unread.data && unread.data > 0 ? (
          <Button variant="secondary" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
            Mark all as read
          </Button>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        <NotificationList
          items={notifications.data ?? []}
          loading={notifications.isLoading}
          onOpen={openNotification}
          emptyLabel="No notifications yet."
        />
      </Card>
    </div>
  );
}
