import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../lib/apiClient";
import { Holiday, LeaveBalance, LeaveRequest, LeaveType } from "../types/hrms";

export interface LeavesBootstrapData {
  leaveTypes: LeaveType[];
  leaveBalances: LeaveBalance[];
  leaveRequests: LeaveRequest[];
  holidays: Holiday[];
}


export const LEAVES_QUERY_KEY = ["leaves", "bootstrap"] as const;

/**
 * Fetches leave types, balances, requests, and holidays with automatic
 * request deduplication and ETag-backed caching.
 */
export function useLeavesBootstrap(enabled = true) {
  return useQuery({
    queryKey: LEAVES_QUERY_KEY,
    queryFn: async () => {
      const res = await apiRequest<{ success: boolean; data: LeavesBootstrapData }>(
        "/api/leaves/bootstrap"
      );
      return res.data;
    },
    enabled,
    staleTime: 60 * 1000,
  });
}

export interface ApplyLeavePayload {
  employeeId: string;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  days: number;
  isHalfDay?: boolean;
  halfDaySession?: "FIRST_HALF" | "SECOND_HALF";
  reason: string;
}

/**
 * Optimistically adds a new leave request to the UI (< 16ms)
 * and rolls back if the backend rejects it.
 */
export function useApplyLeave() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: ApplyLeavePayload) => {
      return apiRequest<{ success: boolean; data: LeaveRequest }>("/api/leaves/requests", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: LEAVES_QUERY_KEY });
      const previous = queryClient.getQueryData<LeavesBootstrapData>(LEAVES_QUERY_KEY);

      if (previous) {
        const optimisticRequest = {
          id: `optimistic-${Date.now()}`,
          employeeId: payload.employeeId,
          leaveTypeId: payload.leaveTypeId,
          fromDate: payload.fromDate,
          toDate: payload.toDate,
          days: payload.days,
          isHalfDay: Boolean(payload.isHalfDay),
          halfDaySession: payload.halfDaySession,
          reason: payload.reason,
          status: "PENDING",
          appliedDate: new Date().toISOString().slice(0, 10),
        } as unknown as LeaveRequest;

        queryClient.setQueryData<LeavesBootstrapData>(LEAVES_QUERY_KEY, (old) => {
          if (!old) return old;
          return {
            ...old,
            leaveRequests: [optimisticRequest, ...old.leaveRequests],
          };
        });
      }
      return { previous };
    },
    onError: (_err, _payload, context) => {
      if (context?.previous) {
        queryClient.setQueryData(LEAVES_QUERY_KEY, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: LEAVES_QUERY_KEY });
    },
  });
}

