import { storage, STORAGE_KEYS } from "./storage";
import { CurrentUser } from "../types/hrms";

export const DEFAULT_USER: CurrentUser = {
  id: "SuperAdmin",
  name: "Ummeaiman Ansari",
  email: "hrmsadmin@gryphonacademy.co.in",
  role: "SUPER_ADMIN",
  avatar: "",
  employeeId: "SuperAdmin",
  designation: "Management Trainee - Human Resources",
  department: "Information Technology",
};

const DATA_SOURCE_VERSION = "backend_v1_gryphon";

export function initializeHrmsStorage(forceReset = false) {
  const sourceVersion = storage.get<string>("hrms_data_source", "");
  const cachedEmployees = storage.get<Array<{ id?: string; email?: string }>>(STORAGE_KEYS.EMPLOYEES, []);
  const hasLegacyDummyData =
    storage.get<string>("hrms_data_month", "") === "2026-11" ||
    (Array.isArray(cachedEmployees) &&
      cachedEmployees.some(
        (e) =>
          (typeof e?.id === "string" && e.id.startsWith("EMP-10")) ||
          (typeof e?.email === "string" && e.email.endsWith("@ga-hrms.io"))
      ));

  if (forceReset || sourceVersion !== DATA_SOURCE_VERSION || hasLegacyDummyData) {
    Object.values(STORAGE_KEYS).forEach((key) => {
      if (key !== STORAGE_KEYS.USER) {
        localStorage.removeItem(key);
      }
    });
    localStorage.removeItem("hrms_data_month");
    localStorage.removeItem("ga_hrms_appraisal_cycles");
    localStorage.removeItem("ga_hrms_kra_assignments");
    localStorage.removeItem("ga_hrms_employee_appraisals");

    const cachedUser = storage.get<CurrentUser | null>(STORAGE_KEYS.USER, null);
    if (cachedUser?.email?.endsWith("@ga-hrms.io")) {
      localStorage.removeItem(STORAGE_KEYS.USER);
      localStorage.removeItem("ga_hrms_token");
    }

    const remembered = localStorage.getItem("ga_hrms_remember_email");
    if (remembered?.endsWith("@ga-hrms.io")) {
      localStorage.removeItem("ga_hrms_remember_email");
    }

    storage.set("hrms_data_source", DATA_SOURCE_VERSION);
    storage.set(STORAGE_KEYS.INITIALIZED, true);
  }
}
