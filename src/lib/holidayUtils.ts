import { CompanySettings, Employee, Holiday, Shift } from "../types/hrms";

const DAY_KEYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

export const DEFAULT_WEEKDAY_SCHEDULES: Record<
  string,
  { enabled: boolean; startTime: string; endTime: string }
> = {
  MON: { enabled: true, startTime: "10:00", endTime: "19:30" },
  TUE: { enabled: true, startTime: "10:00", endTime: "19:00" },
  WED: { enabled: true, startTime: "10:00", endTime: "19:00" },
  THU: { enabled: true, startTime: "10:00", endTime: "19:00" },
  FRI: { enabled: true, startTime: "10:00", endTime: "19:30" },
  SAT: { enabled: true, startTime: "10:00", endTime: "18:00" },
  SUN: { enabled: false, startTime: "00:00", endTime: "00:00" },
};

export function isLastSaturdayDate(dateStr: string): boolean {
  const parts = String(dateStr || "").slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return false;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  if (dt.getDay() !== 6) return false;
  const daysInMonth = new Date(y, m, 0).getDate();
  return d + 7 > daysInMonth;
}

export function getLastSaturdayOfMonthStr(year: number, monthIndexZeroBased: number): string {
  const daysInMonth = new Date(year, monthIndexZeroBased + 1, 0).getDate();
  for (let d = daysInMonth; d >= 1; d--) {
    if (new Date(year, monthIndexZeroBased, d).getDay() === 6) {
      return `${year}-${String(monthIndexZeroBased + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }
  return "";
}

export function getWorkingLastSaturdays(settings?: CompanySettings | null): string[] {
  const list = settings?.attendancePolicy?.workingLastSaturdays;
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
}

export function formatShiftClock12(hhmm: string): string {
  const [hRaw, mRaw] = String(hhmm || "").split(":").map(Number);
  const h = Number.isFinite(hRaw) ? hRaw : 10;
  const m = Number.isFinite(mRaw) ? mRaw : 0;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export function isWeeklyOffDate(
  dateStr: string,
  shift?: Shift | null,
  workingLastSaturdays: string[] = []
): boolean {
  const parts = String(dateStr || "").slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return false;
  const [y, m, d] = parts;
  const dow = new Date(y, m - 1, d).getDay();
  const key = DAY_KEYS[dow] ?? "MON";
  const lastSat = isLastSaturdayDate(dateStr);
  if (lastSat) {
    return !workingLastSaturdays.includes(dateStr);
  }
  if (dow === 6) {
    // Non-last Saturdays are working days (10:00-18:00) unless explicitly disabled in daySchedules
    if (shift?.daySchedules?.SAT) {
      return shift.daySchedules.SAT.enabled === false;
    }
    return false;
  }
  if (shift?.daySchedules && shift.daySchedules[key]) {
    return shift.daySchedules[key].enabled === false;
  }
  if (dow === 0) return true;
  if (Array.isArray(shift?.workDays) && shift.workDays.length > 0) {
    const normalized = new Set(shift.workDays.map((w) => String(w).slice(0, 3).toUpperCase()));
    if (!normalized.has(key)) return true;
  }
  return false;
}

export function getEffectiveShiftTimingForDate(
  dateStr: string,
  shift?: Shift | null,
  settings?: CompanySettings | null
): {
  dayKey: string;
  isWeeklyOff: boolean;
  isLastSaturday: boolean;
  isLastSatWorking: boolean;
  startTime: string;
  endTime: string;
  displayRange: string;
} {
  const workingLastSats = getWorkingLastSaturdays(settings);
  const parts = String(dateStr || "").slice(0, 10).split("-").map(Number);
  const dow =
    parts.length === 3 && !parts.some(isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2]).getDay()
      : 1;
  const dayKey = DAY_KEYS[dow] ?? "MON";
  const isLastSat = isLastSaturdayDate(dateStr);
  const isLastSatWorking = isLastSat && workingLastSats.includes(dateStr);
  const off = isWeeklyOffDate(dateStr, shift, workingLastSats);

  if (off) {
    return {
      dayKey,
      isWeeklyOff: true,
      isLastSaturday: isLastSat,
      isLastSatWorking: false,
      startTime: "00:00",
      endTime: "00:00",
      displayRange: isLastSat ? "Last Saturday Off (Holiday)" : "Weekly Off (Holiday)",
    };
  }

  const dayCfg =
    shift?.daySchedules?.[dayKey] ??
    settings?.attendancePolicy?.daySchedules?.[dayKey] ??
    DEFAULT_WEEKDAY_SCHEDULES[dayKey];

  const startTime =
    dayCfg?.enabled && dayCfg.startTime && dayCfg.startTime !== "00:00"
      ? dayCfg.startTime
      : DEFAULT_WEEKDAY_SCHEDULES[dayKey]?.startTime || shift?.startTime || "10:00";
  const endTime =
    dayCfg?.enabled && dayCfg.endTime && dayCfg.endTime !== "00:00"
      ? dayCfg.endTime
      : DEFAULT_WEEKDAY_SCHEDULES[dayKey]?.endTime || shift?.endTime || "19:00";

  return {
    dayKey,
    isWeeklyOff: false,
    isLastSaturday: isLastSat,
    isLastSatWorking,
    startTime,
    endTime,
    displayRange: `${formatShiftClock12(startTime)} – ${formatShiftClock12(endTime)}`,
  };
}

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
  employee?: Employee | null,
  workingLastSaturdays: string[] = []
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
    const isWeeklyOff =
      dayOfWeek === 0 || (isLastSaturday && !workingLastSaturdays.includes(dateStr));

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
export function checkSandwichLeave(
  fromDate: string,
  workingLastSaturdays: string[] = []
): boolean {
  const parts = fromDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return false;
  const from = new Date(parts[0], parts[1] - 1, parts[2]);
  if (isNaN(from.getTime()) || from.getDay() !== 1) return false; // Must be Monday

  const sat = new Date(from);
  sat.setDate(sat.getDate() - 2); // Preceding Saturday
  const daysInMonth = new Date(sat.getFullYear(), sat.getMonth() + 1, 0).getDate();
  const satStr = `${sat.getFullYear()}-${String(sat.getMonth() + 1).padStart(2, "0")}-${String(sat.getDate()).padStart(2, "0")}`;
  return sat.getDate() + 7 > daysInMonth && !workingLastSaturdays.includes(satStr);
}

