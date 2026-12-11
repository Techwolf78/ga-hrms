import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getAuthToken } from "../lib/apiClient";
import { ATTENDANCE_QUERY_KEY } from "./useAttendanceQuery";
import { LEAVES_QUERY_KEY } from "./useLeavesQuery";

const API_BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:4000/api";

/**
 * Subscribes to backend Server-Sent Events (/api/events/stream) using authenticated fetch
 * streaming so the Bearer JWT is sent in headers (never in URLs) and only connects when signed in.
 */
export function useRealtimeSync(enabled = true) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const token = getAuthToken();
    if (!enabled || !token) return;

    const controller = new AbortController();
    const base = API_BASE.replace(/\/+$/, "");
    const streamUrl = base.endsWith("/api") ? `${base}/events/stream` : `${base}/api/events/stream`;

    async function connectStream() {
      try {
        const res = await fetch(streamUrl, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        });

        if (!res.ok || !res.body) return;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            for (const line of frame.split("\n")) {
              if (!line.startsWith("data:")) continue;
              const raw = line.slice(5).trim();
              if (!raw) continue;
              try {
                const parsed = JSON.parse(raw) as { type?: string };
                if (parsed.type === "ATTENDANCE_UPDATED") {
                  queryClient.invalidateQueries({ queryKey: ATTENDANCE_QUERY_KEY });
                } else if (parsed.type === "LEAVES_UPDATED") {
                  queryClient.invalidateQueries({ queryKey: LEAVES_QUERY_KEY });
                }
              } catch {
                // Ignore keepalive or non-JSON frames
              }
            }
          }
        }
      } catch {
        // Ignore abort / offline disconnect errors
      }
    }

    void connectStream();

    return () => {
      controller.abort();
    };
  }, [enabled, queryClient]);
}
