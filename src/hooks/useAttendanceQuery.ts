import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../lib/apiClient";
import { AttendanceRecord, AttendanceRegularization, Shift } from "../types/hrms";

export interface AttendanceBootstrapData {
  shifts: Shift[];
  attendanceRecords: AttendanceRecord[];
  regularizations: AttendanceRegularization[];
}

export const ATTENDANCE_QUERY_KEY = ["attendance", "bootstrap"] as const;

/**
 * Fetches shifts, attendance records, and regularizations with automatic
 * request deduplication and ETag-backed caching.
 */
export function useAttendanceBootstrap(enabled = true) {
  return useQuery({
    queryKey: ATTENDANCE_QUERY_KEY,
    queryFn: async () => {
      const res = await apiRequest<{ success: boolean; data: AttendanceBootstrapData }>(
        "/api/attendance/bootstrap"
      );
      return res.data;
    },
    enabled,
    staleTime: 30 * 1000,
  });
}

export interface PunchPayload {
  employeeId: string;
  date: string;
  time: string;
  type: "IN" | "OUT";
  source?: string;
  location?: string;
}

/**
 * Optimistically records an attendance punch in the UI (< 16ms)
 * and reconciles with the backend response.
 */
export function useAttendancePunch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: PunchPayload) => {
      return apiRequest<{ success: boolean; data: AttendanceRecord }>(
        "/api/attendance/punch",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ATTENDANCE_QUERY_KEY });
      const previous = queryClient.getQueryData<AttendanceBootstrapData>(ATTENDANCE_QUERY_KEY);

      if (previous) {
        queryClient.setQueryData<AttendanceBootstrapData>(ATTENDANCE_QUERY_KEY, (old) => {
          if (!old) return old;
          const idx = old.attendanceRecords.findIndex(
            (r) => r.employeeId === payload.employeeId && r.date === payload.date
          );
          const updatedRecords = [...old.attendanceRecords];
          if (idx >= 0) {
            const existing = updatedRecords[idx];
            updatedRecords[idx] = {
              ...existing,
              firstIn: payload.type === "IN" && !existing.firstIn ? payload.time : existing.firstIn,
              lastOut: payload.type === "OUT" ? payload.time : existing.lastOut,
            };
          }
          return { ...old, attendanceRecords: updatedRecords };
        });
      }
      return { previous };
    },
    onError: (_err, _payload, context) => {
      if (context?.previous) {
        queryClient.setQueryData(ATTENDANCE_QUERY_KEY, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ATTENDANCE_QUERY_KEY });
    },
  });
}

