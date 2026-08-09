import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotificationItem } from "@pahuna/shared";
import { api } from "../../lib/api";

interface NotificationsResponse {
  data: NotificationItem[];
}
interface UnreadResponse {
  data: { count: number };
}
interface ReadAllResponse {
  data: { count: number };
}

export const notificationsKeys = {
  list: ["notifications"] as const,
  unread: ["notifications", "unread"] as const,
};

export function useNotifications() {
  return useQuery({
    queryKey: notificationsKeys.list,
    queryFn: () => api<NotificationsResponse>("/notifications").then((r) => r.data),
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: notificationsKeys.unread,
    queryFn: () => api<UnreadResponse>("/notifications/unread-count").then((r) => r.data.count),
    refetchInterval: 60_000,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationsKeys.list });
      queryClient.invalidateQueries({ queryKey: notificationsKeys.unread });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<ReadAllResponse>("/notifications/read-all", { method: "POST" }).then((r) => r.data.count),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationsKeys.list });
      queryClient.invalidateQueries({ queryKey: notificationsKeys.unread });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}
