import { useQuery } from "@tanstack/react-query";
import type { CalendarEvent } from "@pahuna/shared";
import { api } from "../../lib/api";

interface CalendarResponse {
  data: {
    from: string;
    to: string;
    events: CalendarEvent[];
  };
}

export function useCalendar(from: Date, to: Date, branchId?: string) {
  const params = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
  });
  if (branchId) params.set("branchId", branchId);
  const qs = params.toString();

  return useQuery({
    queryKey: ["calendar", from.toISOString(), to.toISOString(), branchId ?? ""],
    queryFn: () => api<CalendarResponse>(`/calendar?${qs}`).then((r) => r.data),
  });
}
