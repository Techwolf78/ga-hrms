import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { getAuthToken } from "../lib/apiClient";
import { useAuth } from "../lib/authContext";
import { useHrms } from "../lib/hrmsContext";
import { ATTENDANCE_QUERY_KEY } from "./useAttendanceQuery";
import { LEAVES_QUERY_KEY } from "./useLeavesQuery";

const API_BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:4000/api";
const FOCUS_SYNC_THROTTLE_MS = 3000;
const ROUTE_SYNC_THROTTLE_MS = 2000;

/**
 * Keeps live operational data (leaves, attendance, regularizations, notifications)
 * synchronized in real time via:
 * 1. Authenticated Server-Sent Events (/api/events/stream) with auto-reconnect
 * 2. Instant silent refresh on window focus / tab visibility
 * 3. Instant silent refresh when navigating to leave/time/dashboard routes
 */
export function useRealtimeSync(enabled = true) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const { user } = useAuth();
  const {
    refreshAttendance,
    refreshLeaves,
    refreshNotifications,
    refreshCoreData,
  } = useHrms();

  const lastFocusSyncRef = useRef(0);
  const lastLeaveRouteSyncRef = useRef(0);
  const lastAttendanceRouteSyncRef = useRef(0);
  const isInitialRouteRef = useRef(true);

  // Keep latest callbacks in refs so SSE effect doesn't tear down on callback identity changes
  const callbacksRef = useRef({
    refreshAttendance,
    refreshLeaves,
    refreshNotifications,
    refreshCoreData,
  });
  callbacksRef.current = {
    refreshAttendance,
    refreshLeaves,
    refreshNotifications,
    refreshCoreData,
  };

  // 1. SSE Stream with automatic reconnect
  useEffect(() => {
    const token = getAuthToken();
    if (!enabled || !token) return;

    const controller = new AbortController();
    const base = API_BASE.replace(/\/+$/, "");
    const streamUrl = base.endsWith("/api") ? `${base}/events/stream` : `${base}/api/events/stream`;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let hasConnectedOnce = false;
    let authRejected = false;

    async function connectStream() {
      if (controller.signal.aborted || authRejected) return;
      try {
        const res = await fetch(streamUrl, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        });

        if (res.status === 401 || res.status === 403) {
          authRejected = true;
          return;
        }
        if (!res.ok || !res.body) {
          throw new Error(`SSE HTTP ${res.status}`);
        }

        attempt = 0;
        if (hasConnectedOnce) {
          void callbacksRef.current.refreshCoreData();
        }
        hasConnectedOnce = true;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const pendingTimers = new Map<string, number>();
        const schedule = (key: string, fn: () => void) => {
          const prev = pendingTimers.get(key);
          if (prev) window.clearTimeout(prev);
          pendingTimers.set(
            key,
            window.setTimeout(() => {
              pendingTimers.delete(key);
              fn();
            }, 300)
          );
        };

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
                  schedule("ATTENDANCE", () => {
                    void callbacksRef.current.refreshAttendance();
                    void callbacksRef.current.refreshNotifications();
                    void queryClient.invalidateQueries({ queryKey: ATTENDANCE_QUERY_KEY });
                  });
                } else if (parsed.type === "LEAVES_UPDATED") {
                  schedule("LEAVES", () => {
                    void callbacksRef.current.refreshLeaves();
                    void callbacksRef.current.refreshNotifications();
                    void queryClient.invalidateQueries({ queryKey: LEAVES_QUERY_KEY });
                  });
                } else if (parsed.type === "EMPLOYEES_UPDATED") {
                  schedule("EMPLOYEES", () => {
                    void callbacksRef.current.refreshCoreData();
                    void callbacksRef.current.refreshNotifications();
                  });
                } else if (parsed.type === "PAYROLL_UPDATED") {
                  schedule("PAYROLL", () => {
                    void callbacksRef.current.refreshCoreData();
                    void callbacksRef.current.refreshNotifications();
                  });
                } else if (parsed.type === "NOTIFICATIONS_UPDATED") {
                  schedule("NOTIFICATIONS", () => {
                    void callbacksRef.current.refreshNotifications();
                  });
                } else if (parsed.type === "TICKETS_UPDATED") {
                  schedule("TICKETS", () => {
                    void callbacksRef.current.refreshNotifications();
                    window.dispatchEvent(new CustomEvent("hrms:tickets-updated"));
                  });
                }
              } catch {
                // Ignore keepalive or non-JSON frames
              }
            }
          }
        }
      } catch {
        // Ignore abort; reconnect on transient disconnect
      }

      if (!controller.signal.aborted && !authRejected) {
        const delayMs = Math.min(15000, 2000 * Math.pow(2, attempt));
        attempt += 1;
        reconnectTimer = setTimeout(() => {
          void connectStream();
        }, delayMs);
      }
    }

    void connectStream();

    return () => {
      controller.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [enabled, user?.id, queryClient]);

  // 2. Window focus & tab visibility silent re-sync
  useEffect(() => {
    if (!enabled || !user?.id || !getAuthToken()) return;

    const triggerFocusSync = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastFocusSyncRef.current < FOCUS_SYNC_THROTTLE_MS) return;
      lastFocusSyncRef.current = now;
      void callbacksRef.current.refreshCoreData();
      window.dispatchEvent(new CustomEvent("hrms:tickets-updated"));
    };

    window.addEventListener("focus", triggerFocusSync);
    document.addEventListener("visibilitychange", triggerFocusSync);

    return () => {
      window.removeEventListener("focus", triggerFocusSync);
      document.removeEventListener("visibilitychange", triggerFocusSync);
    };
  }, [enabled, user?.id]);

  // 3. Route-navigation silent re-sync (no skeleton flash)
  useEffect(() => {
    if (!enabled || !user?.id || !getAuthToken()) return;
    if (isInitialRouteRef.current) {
      isInitialRouteRef.current = false;
      return;
    }

    const path = location.pathname;
    const now = Date.now();

    if (path.startsWith("/leave")) {
      if (now - lastLeaveRouteSyncRef.current >= ROUTE_SYNC_THROTTLE_MS) {
        lastLeaveRouteSyncRef.current = now;
        void callbacksRef.current.refreshLeaves();
      }
    } else if (path.startsWith("/time")) {
      if (now - lastAttendanceRouteSyncRef.current >= ROUTE_SYNC_THROTTLE_MS) {
        lastAttendanceRouteSyncRef.current = now;
        void callbacksRef.current.refreshAttendance();
      }
    } else if (path === "/dashboard") {
      if (
        now - lastLeaveRouteSyncRef.current >= ROUTE_SYNC_THROTTLE_MS ||
        now - lastAttendanceRouteSyncRef.current >= ROUTE_SYNC_THROTTLE_MS
      ) {
        lastLeaveRouteSyncRef.current = now;
        lastAttendanceRouteSyncRef.current = now;
        void callbacksRef.current.refreshCoreData();
      }
    } else if (path === "/admin/notifications" || path === "/notifications") {
      void callbacksRef.current.refreshNotifications();
    } else if (path.startsWith("/tickets")) {
      window.dispatchEvent(new CustomEvent("hrms:tickets-updated"));
    }
  }, [enabled, user?.id, location.pathname]);
}
