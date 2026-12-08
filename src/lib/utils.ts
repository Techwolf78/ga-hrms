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
 * Calculate statutory Indian payroll components based on monthly CTC
 * Aligned with the revised EPFO wage ceiling of ₹25,000 / month (max employee PF ₹3,000 / month)
 */
export function calculateSalaryComponents(monthlyCtc: number, options?: { uncappedPf?: boolean }) {
  // Typical enterprise structure: Basic 50%, HRA 25%, Special Allowance 25%
  const basic = Math.round(monthlyCtc * 0.50);
  const hra = Math.round(monthlyCtc * 0.25);
  const conveyance = 1600;
  const medicalAllowance = 1250;
  const specialAllowance = Math.max(0, monthlyCtc - (basic + hra + conveyance + medicalAllowance));
  const grossEarnings = basic + hra + specialAllowance + conveyance + medicalAllowance;

  // Revised EPFO Wage Ceiling: ₹25,000 / month (12% = ₹3,000 statutory cap)
  const pfWageCeiling = 25000;
  const pfWages = Math.min(basic, pfWageCeiling);
  const pfEmployee = options?.uncappedPf
    ? Math.round(basic * 0.12)
    : Math.min(3000, Math.round(basic * 0.12));

  // Employer Statutory Share Breakdown:
  // EPS (Pension): 8.33% capped at ₹2,083/month (on ₹25,000 ceiling)
  const epsEmployer = Math.min(2083, Math.round(pfWages * 0.0833));
  // EPF (Provident Fund): Remainder of 12% = ~3.67%
  const epfEmployer = Math.max(0, pfEmployee - epsEmployer);
  // EDLI: 0.50% capped at ₹125/month
  const edliEmployer = Math.min(125, Math.round(pfWages * 0.005));
  // EPF Admin charges: 0.50%
  const epfAdminCharges = Math.min(125, Math.round(pfWages * 0.005));

  // ESIC: 0.75% of gross if gross <= 21,000; 0 otherwise
  const esicEmployee = grossEarnings <= 21000 ? Math.round(grossEarnings * 0.0075) : 0;
  const esicEmployer = grossEarnings <= 21000 ? Math.round(grossEarnings * 0.0325) : 0;

  // Professional Tax: standard Maharashtra slab (₹200 / month, ₹300 in Feb)
  const professionalTax = 200;

  // Estimated monthly TDS (approximate tax slab estimation)
  const annualGross = grossEarnings * 12;
  let estimatedAnnualTax = 0;
  if (annualGross > 1200000) {
    estimatedAnnualTax = (annualGross - 1200000) * 0.20 + 90000;
  } else if (annualGross > 700000) {
    estimatedAnnualTax = (annualGross - 700000) * 0.10 + 20000;
  }
  const tdsMonthly = Math.round(estimatedAnnualTax / 12);

  const totalDeductions = pfEmployee + esicEmployee + professionalTax + tdsMonthly;
  const netSalary = grossEarnings - totalDeductions;

  return {
    monthlyCtc,
    annualCtc: monthlyCtc * 12,
    basic,
    hra,
    specialAllowance,
    conveyance,
    medicalAllowance,
    bonus: 0,
    grossEarnings,
    pfEmployee,
    epsEmployer,
    epfEmployer,
    edliEmployer,
    epfAdminCharges,
    totalEmployerPf: epfEmployer + epsEmployer + edliEmployer + epfAdminCharges,
    esicEmployee,
    esicEmployer,
    professionalTax,
    tdsMonthly,
    totalDeductions,
    netSalary,
    pfWageCeiling,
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
