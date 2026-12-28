import { Employee } from "../types/hrms";

export function isExitedEmployee(emp?: Pick<Employee, "status"> | null): boolean {
  return emp?.status === "EXITED";
}

export function isPendingExitEmployee(emp?: Pick<Employee, "status"> | null): boolean {
  return (
    emp?.status === "NOTICE_PERIOD" ||
    emp?.status === "RESIGNED" ||
    emp?.status === "TERMINATED"
  );
}

/**
 * Excludes permanently EXITED (post-F&F) employees from operational modules while
 * keeping NOTICE_PERIOD, RESIGNED, and TERMINATED employees visible for F&F & clearance.
 */
export function filterVisibleEmployees<T extends Pick<Employee, "status">>(list: T[]): T[] {
  return list.filter((e) => e.status !== "EXITED");
}

