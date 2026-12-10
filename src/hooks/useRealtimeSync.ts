import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ATTENDANCE_QUERY_KEY } from "./useAttendanceQuery";
import { LEAVES_QUERY_KEY } from "./useLeavesQuery";

const API_BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:4000";

/**
 * Subscribes to backend Server-Sent Events (/api/events/stream) and
 * invalidates only the affected React Query cache when data actually changes.
 */
export function useRealtimeSync(enabled = true) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    const source = new EventSource(`${API_BASE}/api/events/stream`, {
      withCredentials: true,
    });

    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as { type?: string };
        if (parsed.type === "ATTENDANCE_UPDATED") {
          queryClient.invalidateQueries({ queryKey: ATTENDANCE_QUERY_KEY });
        } else if (parsed.type === "LEAVES_UPDATED") {
          queryClient.invalidateQueries({ queryKey: LEAVES_QUERY_KEY });
        }
      } catch {
        // Ignore malformed or keepalive frames
      }
    };

    return () => {
      source.close();
    };
  }, [enabled, queryClient]);
}

