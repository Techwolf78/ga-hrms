import { Department, Employee } from "../types/hrms";

export function isVisibleOrgEmployee(e: Employee): boolean {
  const status = String(e.status || "").toUpperCase();
  if (status === "EXITED" || status === "INACTIVE" || status === "TERMINATED") {
    return false;
  }
  const id = String(e.id || "").toLowerCase();
  const code = String(e.employeeCode || "").toLowerCase();
  if (id === "superadmin" || code === "superadmin") {
    return false;
  }
  return true;
}

export function isManagementDepartment(dept?: Department): boolean {
  if (!dept) return false;
  return dept.name.trim().toLowerCase() === "management";
}

export function getSeniorManagerCandidates(
  employees: Employee[],
  departments: Department[],
  excludeEmployeeId?: string
): Employee[] {
  const mgmtDeptIds = new Set(
    departments.filter(isManagementDepartment).map((d) => d.id)
  );
  return employees
    .filter(
      (e) =>
        isVisibleOrgEmployee(e) &&
        mgmtDeptIds.has(e.departmentId) &&
        e.id !== excludeEmployeeId
    )
    .sort((a, b) => {
      const dateCmp = String(a.joiningDate || "").localeCompare(
        String(b.joiningDate || "")
      );
      if (dateCmp !== 0) return dateCmp;
      return `${a.firstName} ${a.lastName}`.localeCompare(
        `${b.firstName} ${b.lastName}`
      );
    });
}

export function getLeaderDisplayLabel(e: Employee): string {
  return `${e.firstName || ""} ${e.lastName || ""}`.trim();
}

