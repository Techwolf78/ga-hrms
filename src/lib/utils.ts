import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { storage, STORAGE_KEYS } from "./storage";
import { AuditLog, UserRole } from "../types/hrms";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format Indian Rupee currency (e.g. ₹1,50,000)
 */
export function formatINR(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Compact Rupee format (e.g. ₹14.5L, ₹45K)
 */
export function formatCompactINR(amount: number): string {
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)}Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(1)}L`;
  }
  if (amount >= 1000) {
    return `₹${(amount / 1000).toFixed(0)}K`;
  }
  return formatINR(amount);
}

/**
 * Date formatting (e.g., 06 Oct 2026)
 */
export function formatDate(dateString: string | undefined): string {
  if (!dateString) return "N/A";
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  } catch {
    return dateString;
  }
}

export function formatNotificationTime(timestamp: string | undefined): string {
  if (!timestamp) return "";
  try {
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) return timestamp;
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(date);
  } catch {
    return timestamp;
  }
}

/**
 * Time formatting (e.g. 09:30 AM)
 */
export function formatTime(timeStr: string | null | undefined): string {
  if (!timeStr) return "--:--";
  try {
    if (timeStr.includes("-") && timeStr.includes(":")) {
      const parts = timeStr.split("-").map((part) => part.trim());
      if (parts.length === 2 && parts[0].includes(":") && parts[1].includes(":")) {
        return `${formatTime(parts[0])} – ${formatTime(parts[1])}`;
      }
    }
    if (timeStr.includes(":")) {
      const [h, m] = timeStr.split(":").map(Number);
      if (isNaN(h) || isNaN(m)) return timeStr;
      const period = h >= 12 ? "PM" : "AM";
      const displayHours = h % 12 || 12;
      return `${String(displayHours).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
    }
    return timeStr;
  } catch {
    return timeStr;
  }
}

/**
 * Local calendar date in YYYY-MM-DD format (avoids UTC day shift).
 */
export function getLocalDateStr(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Local 24-hour time in HH:mm format.
 */
export function getLocalTimeStr(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/**
 * Calculate working hours between two times (e.g. "09:30" and "18:45" -> 9.25 hrs)
 */
export function calculateHours(inTime: string | null, outTime: string | null): number {
  if (!inTime || !outTime) return 0;
  try {
    const [h1, m1] = inTime.split(":").map(Number);
    const [h2, m2] = outTime.split(":").map(Number);
    const totalMinutes = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (totalMinutes <= 0) return 0;
    return Math.round((totalMinutes / 60) * 10) / 10;
  } catch {
    return 0;
  }
}

/**
 * Calculate statutory Indian payroll components using Gryphon's CA-approved Excel formulas.
 *
 * Forward (from Monthly Gross):
 *   Basic             = ROUND(Gross * 50%, 0)
 *   HRA               = ROUND(Gross * 30%, 0)
 *   Special Allowance = ROUND(Gross * 20%, 0)
 *   Gross             = Basic + HRA + Special Allowance
 *   Employee PF       = IF((Basic + Special) > 25000, 3000, ROUND((Basic + Special) * 0.12, 0))
 *   Professional Tax  = IF(Gross > 25000, 200, 0)
 *   Employee ESIC     = IF((Gross / 2) > 21000, 0, ROUND(Basic * 0.0075, 0))
 *   Employer PF       = IF((Basic + Special) > 25000, 3250, ROUND((Basic + Special) * 0.13, 0))
 *   Employer ESIC     = IF((Gross / 2) > 21000, 0, ROUND(Basic * 0.0325, 0))
 *   Monthly CTC       = Gross + Employer PF + Employer ESIC
 */
export function calculateSalaryFromGross(rawMonthlyGross: number, options?: { uncappedPf?: boolean }) {
  const inputGross = Math.max(0, Math.round(rawMonthlyGross || 0));
  if (inputGross === 0) {
    return {
      monthlyCtc: 0,
      annualCtc: 0,
      basic: 0,
      hra: 0,
      specialAllowance: 0,
      conveyance: 0,
      medicalAllowance: 0,
      bonus: 0,
      grossEarnings: 0,
      pfEmployee: 0,
      epsEmployer: 0,
      epfEmployer: 0,
      edliEmployer: 0,
      epfAdminCharges: 0,
      totalEmployerPf: 0,
      esicEmployee: 0,
      esicEmployer: 0,
      professionalTax: 0,
      tdsMonthly: 0,
      totalDeductions: 0,
      netSalary: 0,
      pfWageCeiling: 25000,
    };
  }

  const basic = Math.round(inputGross * 0.5);
  const hra = Math.round(inputGross * 0.3);
  const specialAllowance = Math.round(inputGross * 0.2);
  const grossEarnings = basic + hra + specialAllowance;

  const pfWageCeiling = 25000;
  const pfWages = basic + specialAllowance;
  const pfEmployee = options?.uncappedPf
    ? Math.round(pfWages * 0.12)
    : pfWages > pfWageCeiling
      ? 3000
      : Math.round(pfWages * 0.12);

  const totalEmployerPf = options?.uncappedPf
    ? Math.round(pfWages * 0.13)
    : pfWages > pfWageCeiling
      ? 3250
      : Math.round(pfWages * 0.13);
  const cappedPfWages = Math.min(pfWages, pfWageCeiling);
  const epsEmployer = Math.min(2083, Math.round(cappedPfWages * 0.0833));
  const epfEmployer = Math.max(0, pfEmployee - epsEmployer);
  const edliEmployer = Math.min(125, Math.round(cappedPfWages * 0.005));
  const epfAdminCharges = Math.min(125, Math.round(cappedPfWages * 0.005));

  const isEsicApplicable = grossEarnings / 2 <= 21000;
  const esicEmployee = isEsicApplicable ? Math.round(basic * 0.0075) : 0;
  const esicEmployer = isEsicApplicable ? Math.round(basic * 0.0325) : 0;

  const professionalTax = grossEarnings > 25000 ? 200 : 0;
  const tdsMonthly = 0;

  const totalDeductions = pfEmployee + esicEmployee + professionalTax + tdsMonthly;
  const netSalary = grossEarnings - totalDeductions;
  const monthlyCtc = grossEarnings + totalEmployerPf + esicEmployer;

  return {
    monthlyCtc,
    annualCtc: monthlyCtc * 12,
    basic,
    hra,
    specialAllowance,
    conveyance: 0,
    medicalAllowance: 0,
    bonus: 0,
    grossEarnings,
    pfEmployee,
    epsEmployer,
    epfEmployer,
    edliEmployer,
    epfAdminCharges,
    totalEmployerPf,
    esicEmployee,
    esicEmployer,
    professionalTax,
    tdsMonthly,
    totalDeductions,
    netSalary,
    pfWageCeiling,
  };
}

export function solveGrossFromMonthlyCtc(targetMonthlyCtc: number): number {
  const target = Math.max(0, Math.round(targetMonthlyCtc || 0));
  if (target === 0) return 0;

  let low = 0;
  let high = target;
  while (low < high) {
    const mid = Math.floor((low + high + 1) / 2);
    if (calculateSalaryFromGross(mid).monthlyCtc <= target) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  const cLow = calculateSalaryFromGross(low).monthlyCtc;
  const cHigh = calculateSalaryFromGross(low + 1).monthlyCtc;
  return Math.abs(target - cHigh) < Math.abs(target - cLow) ? low + 1 : low;
}

export function calculateSalaryComponents(monthlyCtc: number, options?: { uncappedPf?: boolean }) {
  const target = Math.max(0, Math.round(monthlyCtc || 0));
  if (target === 0) return calculateSalaryFromGross(0, options);
  const gross = solveGrossFromMonthlyCtc(target);
  const calc = calculateSalaryFromGross(gross, options);
  return {
    ...calc,
    monthlyCtc: target,
    annualCtc: target * 12,
  };
}

/**
 * Helper to record enterprise audit logs into localStorage
 */
export function recordAuditLog(
  action: string,
  module: AuditLog['module'],
  details: string,
  user?: { id: string; name: string; role: UserRole },
  status: 'SUCCESS' | 'WARNING' | 'FAILED' = 'SUCCESS'
) {
  const currentLogs = storage.get<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, []);
  const newLog: AuditLog = {
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    userId: user?.id || 'SuperAdmin',
    userName: user?.name || 'Super Administrator',
    userRole: user?.role || 'SUPER_ADMIN',
    action,
    module,
    details,
    ipAddress: '192.168.1.104 (Localhost)',
    status,
  };
  storage.set(STORAGE_KEYS.AUDIT_LOGS, [newLog, ...currentLogs.slice(0, 99)]);
}

/**
 * Helper to trigger browser CSV file download
 */
export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csvContent = [
    headers.join(","),
    ...rows.map(row =>
      row
        .map(field => {
          const str = String(field ?? "");
          return str.includes(",") || str.includes('"') || str.includes("\n")
            ? `"${str.replace(/"/g, '""')}"`
            : str;
        })
        .join(",")
    ),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
