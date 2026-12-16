import { Employee, Holiday } from "../types/hrms";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/**
 * Derives the day of week name (e.g. "Monday") from a YYYY-MM-DD date string
 * using local date components to avoid UTC timezone shifts.
 */
export function getDayOfWeek(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return "";
  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);
  if (isNaN(date.getTime())) return "";
  return WEEKDAYS[date.getDay()];
}

export function getHolidayYear(holiday: Holiday): number {
  if (typeof holiday.year === "number" && !isNaN(holiday.year)) {
    return holiday.year;
  }
  const parsed = Number(holiday.date?.slice(0, 4));
  return isNaN(parsed) ? new Date().getFullYear() : parsed;
}

export function isHolidayPublished(holiday: Holiday): boolean {
  return (holiday.status ?? "PUBLISHED") === "PUBLISHED";
}

/**
 * Checks whether a published holiday applies to a specific employee based on their branchId.
 * Employees without an assigned branchId safely receive false so unrelated location holidays are never exposed.
 */
export function isHolidayApplicableToEmployee(
  holiday: Holiday,
  employee?: Employee | null
): boolean {
  if (!isHolidayPublished(holiday)) return false;
  if (!employee?.branchId) return false;
  const branchIds =
    holiday.applicableBranchIds ??
    (holiday as { applicableBranches?: string[] }).applicableBranches ??
    [];
  return branchIds.includes(employee.branchId);
}

export function getApplicableHolidaysForEmployee(
  holidays: Holiday[],
  employee?: Employee | null,
  options?: { includeOptional?: boolean; year?: number }
): Holiday[] {
  const includeOptional = options?.includeOptional ?? true;
  return holidays
    .filter((h) => {
      if (!isHolidayApplicableToEmployee(h, employee)) return false;
      if (!includeOptional && h.isOptional) return false;
      if (options?.year !== undefined && getHolidayYear(h) !== options.year) return false;
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function getUpcomingHolidays(
  holidays: Holiday[],
  fromDateStr?: string,
  limit = 5
): Holiday[] {
  const today = fromDateStr ?? new Date().toISOString().slice(0, 10);
  return holidays
    .filter((h) => isHolidayPublished(h) && h.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

/**
 * Calculates working days between fromDate and toDate (inclusive),
 * excluding weekends (Sat/Sun) and applicable published public holidays.
 * Optional holidays are NOT excluded or auto-deducted.
 */
export function calculateWorkingDays(
  fromDate: string,
  toDate: string,
  holidays: Holiday[],
  employee?: Employee | null
): {
  workingDays: number;
  excludedHolidays: Holiday[];
} {
  const startParts = fromDate.split("-").map(Number);
  const endParts = toDate.split("-").map(Number);
  if (
    startParts.length !== 3 ||
    endParts.length !== 3 ||
    startParts.some(isNaN) ||
    endParts.some(isNaN)
  ) {
    return { workingDays: 0, excludedHolidays: [] };
  }

  const start = new Date(startParts[0], startParts[1] - 1, startParts[2]);
  const end = new Date(endParts[0], endParts[1] - 1, endParts[2]);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
    return { workingDays: 0, excludedHolidays: [] };
  }

  const publicHolidayByDate = new Map<string, Holiday>();
  holidays.forEach((h) => {
    if (!h.isOptional && isHolidayPublished(h)) {
      // If employee is provided, filter by employee's location; otherwise treat as org-wide
      if (!employee || isHolidayApplicableToEmployee(h, employee)) {
        publicHolidayByDate.set(h.date, h);
      }
    }
  });

  let workingDays = 0;
  const excludedHolidays: Holiday[] = [];
  const cur = new Date(start);

  while (cur <= end) {
    const dayOfWeek = cur.getDay();
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    const dateStr = `${y}-${m}-${d}`;

    const daysInMonth = new Date(y, cur.getMonth() + 1, 0).getDate();
    const isLastSaturday = dayOfWeek === 6 && cur.getDate() + 7 > daysInMonth;
    const isWeeklyOff = dayOfWeek === 0 || isLastSaturday;

    if (!isWeeklyOff) {
      const holiday = publicHolidayByDate.get(dateStr);
      if (holiday) {
        excludedHolidays.push(holiday);
      } else {
        workingDays++;
      }
    }
    cur.setDate(cur.getDate() + 1);
  }

  return { workingDays, excludedHolidays };
}

/**
 * Checks if a leave starting on fromDate triggers the 2027 Sandwich Leave Policy
 * (taking leave on the Monday immediately following a Last Saturday Off).
 */
export function checkSandwichLeave(fromDate: string): boolean {
  const parts = fromDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return false;
  const from = new Date(parts[0], parts[1] - 1, parts[2]);
  if (isNaN(from.getTime()) || from.getDay() !== 1) return false; // Must be Monday

  const sat = new Date(from);
  sat.setDate(sat.getDate() - 2); // Preceding Saturday
  const daysInMonth = new Date(sat.getFullYear(), sat.getMonth() + 1, 0).getDate();
  return sat.getDate() + 7 > daysInMonth;
}

