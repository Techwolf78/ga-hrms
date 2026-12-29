import React, { useState, useMemo } from "react";
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  ClockAlert,
} from "lucide-react";
import { AttendanceRecord, Shift, Holiday, AttendanceRegularization } from "../../../types/hrms";
import { useHrms } from "../../../lib/hrmsContext";
import { useAuth } from "../../../lib/authContext";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { formatDate, formatTime } from "../../../lib/utils";
import {
  getEffectiveShiftTimingForDate,
  getWorkingLastSaturdays,
  isHolidayApplicableToEmployee,
  isHolidayPublished,
  isWeeklyOffDate,
} from "../../../lib/holidayUtils";

export interface AttendanceCalendarViewProps {
  records: AttendanceRecord[];
  currentDate?: string; // e.g. "2026-11-20"
  assignedShift?: Shift;
  holidays?: Holiday[];
  regularizations?: AttendanceRegularization[];
  onOpenTimeline: (record: AttendanceRecord) => void;
  onOpenRegularization: (date: string, record?: AttendanceRecord) => void;
  isCheckedIn?: boolean;
  isCheckedOut?: boolean;
  onPunch?: (type: "IN" | "OUT") => void;
}

export function AttendanceCalendarView({
  records,
  currentDate = new Date().toLocaleDateString("en-CA"),
  assignedShift,
  holidays = [],
  regularizations = [],
  onOpenTimeline,
  onOpenRegularization,
  isCheckedIn = false,
  isCheckedOut = false,
  onPunch,
}: AttendanceCalendarViewProps) {
  const { leaveRequests, leaveTypes, employees, settings } = useHrms();
  const { user } = useAuth();
  const currentEmp = useMemo(
    () => employees.find((e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId) || null,
    [employees, user?.employeeId]
  );
  const workingLastSaturdays = useMemo(() => getWorkingLastSaturdays(settings), [settings]);

  const approvedLeaveMap = useMemo(() => {
    const map = new Map<string, { code: string; isHalfDay: boolean }>();
    const emp = employees.find(
      (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
    );
    const myIds = new Set(
      [user?.employeeId, emp?.id, emp?.employeeCode].filter(Boolean) as string[]
    );
    const typeCodeById = new Map(leaveTypes.map((lt) => [lt.id, lt.code]));

    for (const lr of leaveRequests) {
      if (lr.status !== "APPROVED" || !myIds.has(lr.employeeId)) continue;
      const code = (typeCodeById.get(lr.leaveTypeId) || "LV").toUpperCase();
      const isHalfDay = lr.days === 0.5;
      const cur = new Date(lr.fromDate);
      const end = new Date(lr.toDate);
      while (cur <= end) {
        map.set(cur.toISOString().slice(0, 10), { code, isHalfDay });
        cur.setDate(cur.getDate() + 1);
      }
    }
    return map;
  }, [leaveRequests, leaveTypes, employees, user?.employeeId]);
  // Calendar Navigation: default to currentDate's month/year
  const initialDateParts = useMemo(() => {
    const parsed = new Date(`${currentDate}T00:00:00`);
    if (!isNaN(parsed.getTime())) {
      return { year: parsed.getFullYear(), month: parsed.getMonth() };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [currentDate]);

  const [selectedYear, setSelectedYear] = useState(initialDateParts.year);
  const [selectedMonth, setSelectedMonth] = useState(initialDateParts.month);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(currentDate);

  // Compute records map by YYYY-MM-DD (prefer records with punch times)
  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    records.forEach((r) => {
      const existing = map.get(r.date);
      if (existing && existing.firstIn && existing.lastOut && (!r.firstIn || !r.lastOut)) {
        return;
      }
      map.set(r.date, r);
    });
    return map;
  }, [records]);

  // Compute pending regularizations by date
  const pendingRegMap = useMemo(() => {
    const map = new Map<string, AttendanceRegularization>();
    regularizations
      .filter((r) => r.status === "PENDING")
      .forEach((r) => map.set(r.date, r));
    return map;
  }, [regularizations]);

  // Compute holidays map by date (published non-optional, non-EL compulsory holidays)
  const holidayMap = useMemo(() => {
    const map = new Map<string, Holiday>();
    holidays.forEach((h) => {
      if (!isHolidayPublished(h) || h.isOptional || (h as any).deductEl) return;
      if (currentEmp?.branchId && !isHolidayApplicableToEmployee(h, currentEmp)) return;
      map.set(h.date, h);
    });
    return map;
  }, [holidays, currentEmp]);

  // Month navigation helpers
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleJumpToToday = () => {
    setSelectedYear(initialDateParts.year);
    setSelectedMonth(initialDateParts.month);
    setSelectedDateStr(currentDate);
  };

  // Generate 7-day grid cells for the month
  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(selectedYear, selectedMonth, 1).getDay(); // Sunday=0
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(selectedYear, selectedMonth, 0).getDate();

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      record?: AttendanceRecord;
      holiday?: Holiday;
      pendingReg?: AttendanceRegularization;
    }> = [];

    // Preceding month filler days
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevMonth = selectedMonth === 0 ? 11 : selectedMonth - 1;
      const prevYear = selectedMonth === 0 ? selectedYear - 1 : selectedYear;
      const dateStr = `${prevYear}-${String(prevMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      cells.push({
        dateStr,
        dayNum,
        isCurrentMonth: false,
        isToday: dateStr === currentDate,
        record: recordMap.get(dateStr),
        holiday: holidayMap.get(dateStr),
        pendingReg: pendingRegMap.get(dateStr),
      });
    }

    // Current month days
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const dateStr = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      cells.push({
        dateStr,
        dayNum,
        isCurrentMonth: true,
        isToday: dateStr === currentDate,
        record: recordMap.get(dateStr),
        holiday: holidayMap.get(dateStr),
        pendingReg: pendingRegMap.get(dateStr),
      });
    }

    // Trailing month filler days to complete full grid
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let dayNum = 1; dayNum <= remaining; dayNum++) {
      const nextMonth = selectedMonth === 11 ? 0 : selectedMonth + 1;
      const nextYear = selectedMonth === 11 ? selectedYear + 1 : selectedYear;
      const dateStr = `${nextYear}-${String(nextMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      cells.push({
        dateStr,
        dayNum,
        isCurrentMonth: false,
        isToday: dateStr === currentDate,
        record: recordMap.get(dateStr),
        holiday: holidayMap.get(dateStr),
        pendingReg: pendingRegMap.get(dateStr),
      });
    }

    return cells;
  }, [selectedYear, selectedMonth, currentDate, recordMap, holidayMap, pendingRegMap]);

  // Selected date record details
  const selectedRecord = recordMap.get(selectedDateStr);
  const selectedHoliday = holidayMap.get(selectedDateStr);
  const selectedPendingReg = pendingRegMap.get(selectedDateStr);
  const selectedDayTiming = useMemo(
    () => getEffectiveShiftTimingForDate(selectedDateStr, assignedShift, settings),
    [selectedDateStr, assignedShift, settings]
  );

  // Month Statistics (scoped to selectedMonth/selectedYear)
  const monthPrefix = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`;
  const monthRecords = records.filter((r) => r.date.startsWith(monthPrefix));
  const totalPresent = monthRecords.filter((r) => r.status === "PRESENT").length;
  const totalAbsent = monthRecords.filter((r) => r.status === "ABSENT" && (r as any).correctionCode !== "-").length;
  const totalLate = monthRecords.filter((r) => r.status === "LATE").length;
  const totalHalfDay = monthRecords.filter((r) => r.status === "HALF_DAY").length;
  const scheduledHolidaysAndOffs = calendarCells
    .filter((c) => c.isCurrentMonth)
    .filter(
      (c) =>
        Boolean(c.holiday) ||
        c.record?.status === "HOLIDAY" ||
        c.record?.status === "WEEK_OFF" ||
        isWeeklyOffDate(c.dateStr, assignedShift, workingLastSaturdays)
    ).length;
  const totalHours = monthRecords.reduce((acc, r) => acc + (r.workingHours || 0), 0);
  const averageHoursPerWorkingDay = totalPresent + totalLate > 0
    ? (totalHours / (totalPresent + totalLate)).toFixed(1)
    : "0.0";
  const workingDaysCount = Math.max(
    0,
    calendarCells.filter((c) => c.isCurrentMonth).length - scheduledHolidaysAndOffs
  );

  // Today's record
  const todayRecord = recordMap.get(currentDate);

  return (
    <div className="space-y-4">
      {/* 1. Sleek Enterprise Monthly Summary Bar (No AI-slop colorful cards or 01-06 numbered circles) */}
      <div className="bg-white rounded-card border border-surface-border px-4 py-3 shadow-card flex flex-wrap items-center justify-between gap-y-2 gap-x-6 text-xs">
        <div className="flex items-center gap-6 flex-wrap">
          <div className="flex items-baseline gap-1.5">
            <span className="text-text-secondary text-[11px] font-medium">Present Days</span>
            <span className="font-bold text-text-primary text-sm">{totalPresent}</span>
            <span className="text-[10px] text-emerald-600 font-medium">
              ({workingDaysCount > 0 ? ((totalPresent / workingDaysCount) * 100).toFixed(0) : 0}%)
            </span>
          </div>

          <div className="h-4 w-px bg-surface-border hidden sm:block" />

          <div className="flex items-baseline gap-1.5">
            <span className="text-text-secondary text-[11px] font-medium">Late Marks</span>
            <span className={`font-bold text-sm ${totalLate > 0 ? "text-amber-700" : "text-text-primary"}`}>
              {totalLate}
            </span>
          </div>

          <div className="h-4 w-px bg-surface-border hidden sm:block" />

          <div className="flex items-baseline gap-1.5">
            <span className="text-text-secondary text-[11px] font-medium">Half Day / Leave</span>
            <span className="font-bold text-text-primary text-sm">{totalHalfDay}</span>
          </div>

          <div className="h-4 w-px bg-surface-border hidden sm:block" />

          <div className="flex items-baseline gap-1.5">
            <span className="text-text-secondary text-[11px] font-medium">Absent</span>
            <span className={`font-bold text-sm ${totalAbsent > 0 ? "text-rose-700" : "text-text-primary"}`}>
              {totalAbsent}
            </span>
          </div>

          <div className="h-4 w-px bg-surface-border hidden md:block" />

          <div className="flex items-baseline gap-1.5">
            <span className="text-text-secondary text-[11px] font-medium">Holidays & Offs</span>
            <span className="font-bold text-text-primary text-sm">{scheduledHolidaysAndOffs}d</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-text-secondary text-[11px] font-mono tabular-nums">
          <span>Avg Logged:</span>
          <strong className="text-text-primary font-bold">{averageHoursPerWorkingDay}h / day</strong>
        </div>
      </div>

      {/* 2. Main Calendar & Inspector Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Calendar (8 cols on desktop) */}
        <div className="lg:col-span-8 bg-white rounded-card border border-surface-border shadow-card overflow-hidden">
          {/* Calendar Header with Navigation and Legend */}
          <div className="px-4 py-3 border-b border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={handlePrevMonth}
                className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-subtle transition-colors"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <h2 className="text-sm font-bold text-text-primary tracking-tight min-w-[130px] text-center">
                {monthNames[selectedMonth]} {selectedYear}
              </h2>

              <button
                onClick={handleNextMonth}
                className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-subtle transition-colors"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                onClick={handleJumpToToday}
                className="ml-1 px-2 py-0.5 rounded text-[11px] text-text-secondary hover:text-text-primary hover:bg-surface-subtle transition-colors font-medium border border-surface-border"
              >
                Today
              </button>
            </div>

            {/* Subtle Legend */}
            <div className="flex items-center gap-3 text-[11px] text-text-secondary flex-wrap">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Present
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Late
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Absent
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#111312]" />
                Holiday
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-slate-300" />
                Off
              </span>
            </div>
          </div>

          {/* Weekday Row (Clean neutral border, NOT electric blue) */}
          <div className="grid grid-cols-7 border-b border-surface-border bg-surface-subtle/50 text-[11px] font-semibold text-text-secondary uppercase tracking-wider py-2 text-center">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Calendar 7-Day Grid */}
          <div className="grid grid-cols-7 border-collapse divide-x divide-y divide-surface-border">
            {calendarCells.map((cell) => {
              const isSelected = selectedDateStr === cell.dateStr;
              const status = cell.record?.status;

              // Clean enterprise cell styling
              let cellBg = "bg-white";
              let statusLabel = "";
              let statusBadgeClass = "text-text-muted";

              const isScheduledOff = isWeeklyOffDate(cell.dateStr, assignedShift, workingLastSaturdays);
              const approvedLeave = approvedLeaveMap.get(cell.dateStr);
              if ((cell.holiday && !(cell.holiday as any).deductEl) || status === "HOLIDAY") {
                cellBg = "bg-blue-50/20";
                statusLabel = cell.holiday?.name || "Holiday";
                statusBadgeClass = "text-blue-700 bg-blue-50 border border-blue-200/60 font-medium";
              } else if (cell.pendingReg) {
                cellBg = "bg-amber-50/20";
                statusLabel = "Reg Pending";
                statusBadgeClass = "text-amber-800 bg-amber-50 border border-amber-300 font-semibold";
              } else if (
                (() => {
                  const dbCode = (cell.record as any)?.correctionCode as string | undefined;
                  if (dbCode) {
                    if (dbCode === "-") {
                      statusLabel = "";
                      return true;
                    }
                    const u = dbCode.toUpperCase().trim();
                    statusLabel =
                      u === "P" || u === "P|P"
                        ? "P|P"
                        : u === "A" || u === "A|A"
                          ? "A|A"
                          : u === "L" || u === "LATE"
                            ? "LATE"
                            : u === "OD" || u === "OD|OD" || u === "TOUR" || u === "TOUR|TOUR"
                              ? "OD"
                              : u === "WO" || u === "WO|WO"
                                ? "OFF"
                                : u === "H" || u === "H|H"
                                  ? cell.holiday?.name || "Holiday"
                                  : u === "LWP" || u === "LWP|LWP"
                                    ? "LWP|LWP"
                                    : u === "CL" || u === "CL|CL"
                                      ? "CL|CL"
                                      : u === "SL" || u === "SL|SL"
                                        ? "SL|SL"
                                        : u === "EL" || u === "EL|EL"
                                          ? "EL|EL"
                                          : dbCode;
                    return true;
                  }
                  try {
                    const raw = localStorage.getItem(`ga_att_corr_${cell.dateStr.slice(0, 7)}`);
                    if (!raw) return false;
                    const map = JSON.parse(raw) as Record<string, string>;
                    const empId = cell.record?.employeeId;
                    if (empId && map[`${empId}_${cell.dateStr}`]) {
                      const rawCode = map[`${empId}_${cell.dateStr}`];
                      statusLabel =
                        rawCode === "LWP"
                          ? "LWP|LWP"
                          : rawCode === "CL"
                            ? "CL|CL"
                            : rawCode === "SL"
                              ? "SL|SL"
                              : rawCode === "EL"
                                ? "EL|EL"
                                : rawCode;
                      return true;
                    }
                  } catch {}
                  return false;
                })()
              ) {
                cellBg =
                  statusLabel === ""
                    ? "bg-white"
                    : statusLabel === "OFF"
                      ? "bg-slate-50/70"
                      : statusLabel.includes("OD")
                        ? "bg-sky-50/25"
                        : statusLabel.includes("A|A") || statusLabel.includes("LWP")
                          ? "bg-rose-50/20"
                          : statusLabel.includes("CL") || statusLabel.includes("SL") || statusLabel.includes("EL")
                            ? "bg-purple-50/25"
                            : statusLabel === "LATE" || statusLabel.includes("|A") || statusLabel.includes("A|")
                              ? "bg-amber-50/20"
                              : "bg-white";
                statusBadgeClass =
                  statusLabel === "OFF"
                    ? "text-slate-600 bg-slate-100 border border-slate-200 font-semibold"
                    : statusLabel.includes("OD")
                      ? "text-sky-700 bg-sky-50 border border-sky-200 font-medium"
                      : statusLabel.includes("A|A") || statusLabel.includes("LWP")
                        ? "text-rose-700 bg-rose-50 border border-rose-200 font-medium"
                        : statusLabel.includes("CL") || statusLabel.includes("SL") || statusLabel.includes("EL")
                          ? "text-purple-700 bg-purple-50 border border-purple-200 font-medium"
                          : statusLabel === "LATE" || statusLabel.includes("|A") || statusLabel.includes("A|")
                            ? "text-amber-800 bg-amber-50 border border-amber-200 font-medium"
                            : "text-emerald-700 bg-emerald-50/70 border border-emerald-200/50";
              } else if (status === "PRESENT") {
                const hasOut = Boolean(cell.record?.lastOut);
                if (cell.record && !hasOut) {
                  cellBg = "bg-amber-50/20";
                  statusLabel = "P|A";
                  statusBadgeClass = "text-amber-700 bg-amber-50 border border-amber-200";
                } else {
                  cellBg = "bg-white";
                  statusLabel = "P|P";
                  statusBadgeClass = "text-emerald-700 bg-emerald-50/70 border border-emerald-200/50";
                }
              } else if (status === "LATE") {
                cellBg = "bg-amber-50/20";
                statusLabel = `Late (${cell.record?.lateMinutes || 15}m)`;
                statusBadgeClass = "text-amber-800 bg-amber-50 border border-amber-200";
              } else if (status === "HALF_DAY") {
                cellBg = "bg-amber-50/20";
                statusLabel = "LWP|P";
                statusBadgeClass = "text-amber-700 bg-amber-50 border border-amber-200";
              } else if (status === "ABSENT") {
                cellBg = "bg-rose-50/20";
                statusLabel = (cell.record?.lateMinutes ?? 0) > 0 ? "LWP|LWP" : "A|A";
                statusBadgeClass = "text-rose-700 bg-rose-50 border border-rose-200";
              } else if (status === "LEAVE" || approvedLeave) {
                cellBg = "bg-purple-50/25";
                if (approvedLeave) {
                  statusLabel = approvedLeave.isHalfDay
                    ? cell.record?.status === "PRESENT" || cell.record?.status === "LATE"
                      ? `P|${approvedLeave.code}`
                      : `${approvedLeave.code}|A`
                    : `${approvedLeave.code}|${approvedLeave.code}`;
                } else {
                  let corrLabel = (cell.record as any)?.correctionCode || "LWP|LWP";
                  try {
                    const raw = localStorage.getItem(`ga_att_corr_${cell.dateStr.slice(0, 7)}`);
                    if (raw) {
                      const map = JSON.parse(raw) as Record<string, string>;
                      const empId = cell.record?.employeeId;
                      if (empId && map[`${empId}_${cell.dateStr}`]) {
                        corrLabel = map[`${empId}_${cell.dateStr}`];
                      }
                    }
                  } catch {}
                  statusLabel = corrLabel;
                }
                statusBadgeClass = "text-purple-700 bg-purple-50 border border-purple-200 font-medium";
              } else if (status === "WEEK_OFF" || (!status && !approvedLeave && isScheduledOff)) {
                cellBg = "bg-slate-50/70";
                statusLabel = "OFF";
                statusBadgeClass = "text-slate-600 bg-slate-100 border border-slate-200 font-semibold";
              } else if (
                cell.isCurrentMonth &&
                cell.dateStr < currentDate &&
                !status &&
                !approvedLeave &&
                !isScheduledOff
              ) {
                cellBg = "bg-rose-50/20";
                statusLabel = "A|A";
                statusBadgeClass = "text-rose-700 bg-rose-50 border border-rose-200";
              }

              return (
                <div
                  key={cell.dateStr}
                  onClick={() => setSelectedDateStr(cell.dateStr)}
                  className={`min-h-[82px] sm:min-h-[92px] p-2 transition-all cursor-pointer relative flex flex-col justify-between ${cellBg} ${
                    !cell.isCurrentMonth ? "opacity-30 bg-surface-subtle/20" : ""
                  } ${
                    isSelected
                      ? "ring-2 ring-inset ring-[#111312] z-10 shadow-sm bg-white"
                      : "hover:bg-surface-subtle/60"
                  }`}
                >
                  {/* Top Row: Date Number and Today Indicator */}
                  <div className="flex items-center justify-between">
                    {cell.isToday ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-[#A3E635] text-[#111312]">
                        Today
                      </span>
                    ) : <span />}

                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        cell.isToday
                          ? "text-[#111312] font-bold"
                          : cell.isCurrentMonth
                          ? "text-text-primary"
                          : "text-text-muted"
                      }`}
                    >
                      {String(cell.dayNum).padStart(2, "0")}
                    </span>
                  </div>

                  {/* Middle: Status Tag */}
                  <div className="my-1 flex items-center gap-1 flex-wrap">
                    {statusLabel ? (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded inline-block truncate max-w-full ${statusBadgeClass}`}
                        title={statusLabel}
                      >
                        {statusLabel}
                      </span>
                    ) : null}
                    {(cell.record?.lateMinutes ?? 0) > 0 && !cell.record?.regularizationId && (
                      <span
                        className="text-[10px] px-1 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold"
                        title={`Late Mark (${cell.record?.lateMinutes}m)`}
                      >
                        ⏱
                      </span>
                    )}
                  </div>

                  {/* Bottom: Punch Time / Hours */}
                  <div className="text-[10px] font-mono tabular-nums text-text-secondary flex items-center justify-between">
                    {cell.record?.firstIn && cell.record?.lastOut ? (
                      <span className="truncate text-text-muted">
                        {formatTime(cell.record.firstIn)} – {formatTime(cell.record.lastOut)}
                      </span>
                    ) : cell.record?.workingHours ? (
                      <span className="text-text-muted">{cell.record.workingHours}h</span>
                    ) : (
                      <span />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Selected Day Inspector & Punch Control (4 cols on desktop) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Selected Day Inspector Panel */}
          {selectedRecord ? (
            <div className="bg-white rounded-card border border-surface-border p-4 shadow-card space-y-3">
              <div className="flex items-center justify-between border-b border-surface-border pb-3">
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    {formatDate(selectedRecord.date)}
                  </h3>
                  <p className="text-[11px] text-text-secondary mt-0.5">
                    {assignedShift?.name || "General Corporate Shift"} · {selectedDayTiming.displayRange}
                  </p>
                </div>
                <Badge
                  variant={
                    selectedRecord.status === "PRESENT"
                      ? "success"
                      : selectedRecord.status === "ABSENT"
                      ? "danger"
                      : selectedRecord.status === "WEEK_OFF"
                      ? "neutral"
                      : "warning"
                  }
                  size="sm"
                >
                  {selectedRecord.status === "WEEK_OFF" ? "OFF" : selectedRecord.status.replace("_", " ")}
                </Badge>
              </div>

              {/* Day Punch Times */}
              <div className="space-y-2 text-xs">
                <div className="p-2.5 rounded bg-surface-subtle/70 border border-surface-border flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-text-muted block">First In</span>
                    <span className="font-mono font-bold text-sm text-text-primary">
                      {selectedRecord.firstIn ? formatTime(selectedRecord.firstIn) : "—"}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-text-muted block">Last Out</span>
                    <span className="font-mono font-bold text-sm text-text-primary">
                      {selectedRecord.lastOut ? formatTime(selectedRecord.lastOut) : "—"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between px-1 text-xs text-text-secondary">
                  <span>Gross Working Hours:</span>
                  <span className="font-mono font-bold text-text-primary">{selectedRecord.workingHours} hrs</span>
                </div>

                {selectedRecord.lateMinutes > 0 && !selectedRecord.regularizationId && (
                  <div className="flex items-center justify-between px-1 text-xs text-amber-700">
                    <span>Late Arrival:</span>
                    <span className="font-mono font-semibold">{selectedRecord.lateMinutes} mins</span>
                  </div>
                )}

                {selectedHoliday && (
                  <div className="p-2 rounded bg-blue-50/70 border border-blue-200 text-xs text-blue-800">
                    <strong>Statutory Holiday:</strong> {selectedHoliday.name} ({selectedHoliday.isOptional ? "Restricted" : "Gazetted"})
                  </div>
                )}

                {selectedPendingReg && (
                  <div className="p-2 rounded bg-amber-50/70 border border-amber-200 text-xs text-amber-800">
                    <strong>Regularization Filed:</strong> Request for {selectedPendingReg.missingPunchType} at {selectedPendingReg.requestedTime}
                  </div>
                )}
              </div>

              {/* Action Buttons for this day */}
              <div className="pt-2 border-t border-surface-border flex items-center justify-between gap-2">
                <Button
                  onClick={() => onOpenTimeline(selectedRecord)}
                  variant="ghost"
                  size="sm"
                  className="text-text-secondary text-xs"
                  leftIcon={<Clock className="w-3.5 h-3.5" />}
                >
                  Raw Punches ({selectedRecord.punches?.length || 0})
                </Button>

                <Button
                  onClick={() => onOpenRegularization(selectedRecord.date, selectedRecord)}
                  variant="outline"
                  size="sm"
                  className="text-xs font-medium"
                  leftIcon={<ClockAlert className="w-3.5 h-3.5 text-text-secondary" />}
                >
                  Regularize
                </Button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-card border border-surface-border p-4 shadow-card space-y-3">
              <div className="flex items-center justify-between border-b border-surface-border pb-3">
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    {formatDate(selectedDateStr)}
                  </h3>
                  <p className="text-[11px] text-text-secondary mt-0.5">
                    {assignedShift?.name || "General Corporate Shift"} · {selectedDayTiming.displayRange}
                  </p>
                </div>
                <Badge
                  variant={
                    selectedHoliday
                      ? "cyan"
                      : selectedDayTiming.isWeeklyOff
                      ? "neutral"
                      : "warning"
                  }
                  size="sm"
                >
                  {selectedHoliday
                    ? "Holiday"
                    : selectedDayTiming.isWeeklyOff
                    ? "OFF"
                    : selectedDayTiming.isLastSatWorking
                    ? "Working Last Sat"
                    : selectedDateStr < currentDate
                    ? "Absent"
                    : "Scheduled"}
                </Badge>
              </div>
              {selectedHoliday ? (
                <div className="p-2.5 rounded bg-blue-50/70 border border-blue-200 text-xs text-blue-800">
                  <strong>Holiday:</strong> {selectedHoliday.name}
                </div>
              ) : selectedDayTiming.isWeeklyOff ? (
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  {selectedDayTiming.isLastSaturday
                    ? "Last Saturday of the month is a scheduled Weekly Off (unless marked Working by HR)."
                    : "Scheduled Weekly Off (Sunday)."}
                </div>
              ) : (
                <div className="text-xs text-text-secondary">
                  Expected Shift Hours: <strong className="text-text-primary">{selectedDayTiming.displayRange}</strong>
                  {selectedDayTiming.isLastSatWorking && (
                    <span className="block text-[11px] text-amber-700 mt-1 font-medium">
                      HR has declared this Last Saturday as an official Working Day.
                    </span>
                  )}
                </div>
              )}
              {!selectedHoliday && !selectedDayTiming.isWeeklyOff && selectedDateStr <= currentDate && (
                <div className="pt-2 border-t border-surface-border flex justify-end">
                  <Button
                    onClick={() => onOpenRegularization(selectedDateStr)}
                    variant="outline"
                    size="sm"
                    className="text-xs font-medium"
                    leftIcon={<ClockAlert className="w-3.5 h-3.5 text-text-secondary" />}
                  >
                    Regularize
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
