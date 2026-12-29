import React, { useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  List,
  Download,
  Clock,
} from "lucide-react";
import { AttendanceRecord, Employee, Holiday, LeaveRequest, Shift } from "../../../types/hrms";
import { Avatar } from "../../../components/ui/Avatar";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { formatTime, cn } from "../../../lib/utils";
import { useHrms } from "../../../lib/hrmsContext";
import {
  getEffectiveShiftTimingForDate,
  getWorkingLastSaturdays,
  isWeeklyOffDate,
} from "../../../lib/holidayUtils";

export interface EmployeeMonthlyDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee | null;
  employeesList: Employee[];
  onSelectEmployee: (emp: Employee) => void;
  attendance: AttendanceRecord[];
  shifts: Shift[];
  holidays: Holiday[];
  leaveRequests: LeaveRequest[];
  initialDate: string;
  onOpenCorrectionModal: (record: AttendanceRecord) => void;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const EmployeeMonthlyDrawer = React.memo(function EmployeeMonthlyDrawer({
  isOpen,
  onClose,
  employee,
  employeesList,
  onSelectEmployee,
  attendance,
  shifts,
  holidays,
  leaveRequests,
  initialDate,
  onOpenCorrectionModal,
}: EmployeeMonthlyDrawerProps) {
  const { settings } = useHrms();
  const workingLastSats = useMemo(() => getWorkingLastSaturdays(settings), [settings]);
  const [viewMode, setViewMode] = useState<"CALENDAR" | "LIST">("CALENDAR");
  const [monthDate, setMonthDate] = useState(() => {
    const d = initialDate ? new Date(`${initialDate}T00:00:00`) : new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selectedDay, setSelectedDay] = useState<string>(initialDate);

  useEffect(() => {
    if (initialDate) {
      const d = new Date(`${initialDate}T00:00:00`);
      if (!isNaN(d.getTime())) {
        setMonthDate({ year: d.getFullYear(), month: d.getMonth() });
        setSelectedDay(initialDate);
      }
    }
  }, [initialDate, employee?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const currentEmpIndex = useMemo(() => {
    if (!employee) return -1;
    return employeesList.findIndex((e) => e.id === employee.id);
  }, [employee, employeesList]);

  const daysInMonth = useMemo(() => {
    return new Date(monthDate.year, monthDate.month + 1, 0).getDate();
  }, [monthDate]);

  const firstDayOfWeek = useMemo(() => {
    return new Date(monthDate.year, monthDate.month, 1).getDay();
  }, [monthDate]);

  const monthPrefix = `${monthDate.year}-${String(monthDate.month + 1).padStart(2, "0")}`;

  const employeeAttendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    if (!employee) return map;
    for (const rec of attendance) {
      if (
        (rec.employeeId === employee.id || rec.employeeId === employee.employeeCode) &&
        rec.date.startsWith(monthPrefix)
      ) {
        map.set(rec.date, rec);
      }
    }
    return map;
  }, [attendance, employee, monthPrefix]);

  const holidayMap = useMemo(() => {
    const map = new Map<string, Holiday>();
    for (const h of holidays) {
      if (h.date.startsWith(monthPrefix)) {
        map.set(h.date, h);
      }
    }
    return map;
  }, [holidays, monthPrefix]);

  const approvedLeaveDates = useMemo(() => {
    const set = new Set<string>();
    if (!employee) return set;
    for (const lr of leaveRequests) {
      if (
        (lr.employeeId === employee.id || lr.employeeId === employee.employeeCode) &&
        lr.status === "APPROVED"
      ) {
        let cur = new Date(`${lr.fromDate}T00:00:00`);
        const end = new Date(`${lr.toDate}T00:00:00`);
        while (cur <= end) {
          const iso = cur.toISOString().slice(0, 10);
          if (iso.startsWith(monthPrefix)) set.add(iso);
          cur.setDate(cur.getDate() + 1);
        }
      }
    }
    return set;
  }, [leaveRequests, employee, monthPrefix]);

  const dayEntries = useMemo(() => {
    const list: {
      dateStr: string;
      dayNum: number;
      isWeekend: boolean;
      record?: AttendanceRecord;
      holiday?: Holiday;
      isLeave: boolean;
    }[] = [];
    const empShift = shifts.find((s) => s.id === employee?.shiftId) || shifts[0];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${monthPrefix}-${String(d).padStart(2, "0")}`;
      list.push({
        dateStr,
        dayNum: d,
        isWeekend: isWeeklyOffDate(dateStr, empShift, workingLastSats),
        record: employeeAttendanceMap.get(dateStr),
        holiday: holidayMap.get(dateStr),
        isLeave: approvedLeaveDates.has(dateStr),
      });
    }
    return list;
  }, [daysInMonth, monthPrefix, employeeAttendanceMap, holidayMap, approvedLeaveDates, shifts, employee?.shiftId, workingLastSats]);

  const isAutoPresent = Boolean(
    employee?.autoPresent || employeesList?.find((e) => e.id === employee?.id)?.autoPresent
  );

  const summary = useMemo(() => {
    let present = 0;
    let late = 0;
    let halfDay = 0;
    let absent = 0;
    let leave = 0;
    let totalHours = 0;
    let hoursCount = 0;

    for (const item of dayEntries) {
      if (isAutoPresent && !item.holiday && !item.isWeekend) {
        present++;
      } else {
        const st = item.record?.status;
        if (st === "PRESENT") {
          present++;
          if ((item.record?.lateMinutes ?? 0) > 0) late++;
        } else if (st === "LATE") {
          present++;
          late++;
        } else if (st === "HALF_DAY") halfDay++;
        else if (st === "ABSENT" && (item.record as any)?.correctionCode !== "-") absent++;
        else if (st === "LEAVE" || item.isLeave) leave++;
      }

      if (item.record && item.record.workingHours > 0) {
        totalHours += item.record.workingHours;
        hoursCount++;
      }
    }

    return {
      present,
      late,
      halfDay,
      absent,
      leave,
      avgHours: hoursCount > 0 ? (totalHours / hoursCount).toFixed(1) : "0.0",
    };
  }, [dayEntries]);

  if (!isOpen || !employee) return null;

  const shift = shifts.find((s) => s.id === employee.shiftId) || shifts[0];
  const selectedEntry = dayEntries.find((d) => d.dateStr === selectedDay) || dayEntries[0];
  const selectedDayTiming = getEffectiveShiftTimingForDate(
    selectedEntry?.dateStr || selectedDay || initialDate,
    shift,
    settings
  );
  const selectedRecord = selectedEntry?.record;
  const sortedPunches = selectedRecord?.punches
    ? [...selectedRecord.punches].sort((a, b) => (a.time || "").localeCompare(b.time || ""))
    : [];

  const handlePrevMonth = () => {
    setMonthDate((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setMonthDate((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  const handleExportCsv = () => {
    const rows = [
      ["Date", "Status", "First In", "Last Out", "Working Hours", "Late Minutes"],
      ...dayEntries.map((d) => [
        d.dateStr,
        d.record?.status ||
          (d.holiday
            ? "HOLIDAY"
            : d.isWeekend
              ? "WEEK_OFF"
              : isAutoPresent
                ? "PRESENT"
                : d.isLeave
                  ? "LEAVE"
                  : "NO_RECORD"),
        d.record?.firstIn || "--",
        d.record?.lastOut || "--",
        d.record?.workingHours ? String(d.record.workingHours) : "0",
        d.record?.lateMinutes ? String(d.record.lateMinutes) : "0",
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${employee.employeeCode}-${monthPrefix}-attendance.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getCellStyle = (item: (typeof dayEntries)[number]) => {
    const dbCode = (item.record as any)?.correctionCode as string | undefined;
    if (dbCode === "-") return "bg-white border-surface-border text-text-secondary";
    if (dbCode && dbCode.toUpperCase().includes("OD")) return "bg-sky-50 border-sky-200 text-sky-900";
    if (isAutoPresent && !item.holiday && !item.isWeekend) {
      return "bg-emerald-50 border-emerald-200 text-emerald-900";
    }
    const st = item.record?.status;
    if (st === "WEEK_OFF") return "bg-gray-50 border-gray-200 text-gray-500";
    if (st === "PRESENT") return "bg-emerald-50 border-emerald-200 text-emerald-900";
    if (st === "LATE") return "bg-amber-50 border-amber-200 text-amber-900";
    if (st === "HALF_DAY") return "bg-orange-50 border-orange-200 text-orange-900";
    if (st === "ABSENT") return "bg-rose-50 border-rose-200 text-rose-900";
    if (st === "LEAVE" || item.isLeave) return "bg-sky-50 border-sky-200 text-sky-900";
    if (item.holiday) return "bg-purple-50 border-purple-200 text-purple-900";
    if (item.isWeekend) return "bg-gray-50 border-gray-200 text-gray-500";
    return "bg-white border-surface-border text-text-secondary";
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end bg-black/30 backdrop-blur-[1px]" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-surface-border flex flex-col animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-surface-border flex items-center justify-between gap-2 bg-surface-subtle/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar name={`${employee.firstName} ${employee.lastName}`} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-text-primary truncate">
                  {employee.firstName} {employee.lastName}
                </h2>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle border border-surface-border text-text-secondary">
                  {employee.employeeCode}
                </span>
              </div>
              <p className="text-[11px] text-text-secondary truncate">
                {shift?.name || "General Corporate Shift"} · {selectedDayTiming.displayRange}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => currentEmpIndex > 0 && onSelectEmployee(employeesList[currentEmpIndex - 1])}
              disabled={currentEmpIndex <= 0}
              className="p-1.5 rounded-lg border border-surface-border text-text-secondary hover:bg-surface-subtle disabled:opacity-40"
              title="Previous employee"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                currentEmpIndex >= 0 &&
                currentEmpIndex < employeesList.length - 1 &&
                onSelectEmployee(employeesList[currentEmpIndex + 1])
              }
              disabled={currentEmpIndex < 0 || currentEmpIndex >= employeesList.length - 1}
              className="p-1.5 rounded-lg border border-surface-border text-text-secondary hover:bg-surface-subtle disabled:opacity-40"
              title="Next employee"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-text-secondary hover:bg-surface-subtle ml-1"
              aria-label="Close drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Controls: Month Switcher + View Toggle + Export */}
        <div className="px-4 py-1.5 border-b border-surface-border flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg border border-surface-border hover:bg-surface-subtle text-text-secondary"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold text-text-primary min-w-[130px] text-center">
              {MONTH_NAMES[monthDate.month]} {monthDate.year}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-lg border border-surface-border hover:bg-surface-subtle text-text-secondary"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-surface-subtle p-0.5 rounded-lg border border-surface-border">
              <button
                type="button"
                onClick={() => setViewMode("CALENDAR")}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded-md flex items-center gap-1 transition-colors",
                  viewMode === "CALENDAR" ? "bg-white text-text-primary shadow-xs" : "text-text-secondary"
                )}
              >
                <CalendarIcon className="w-3.5 h-3.5" />
                Calendar
              </button>
              <button
                type="button"
                onClick={() => setViewMode("LIST")}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded-md flex items-center gap-1 transition-colors",
                  viewMode === "LIST" ? "bg-white text-text-primary shadow-xs" : "text-text-secondary"
                )}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
            </div>
            <Button variant="outline" size="sm" onClick={handleExportCsv} leftIcon={<Download className="w-3.5 h-3.5" />}>
              Export
            </Button>
          </div>
        </div>

        {/* Monthly Summary Pills */}
        <div className="px-4 py-1.5 bg-surface-subtle/40 border-b border-surface-border grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
          <div className="px-2 py-1 rounded-md bg-white border border-surface-border flex items-center justify-between">
            <span className="text-[10px] text-text-secondary uppercase">Present</span>
            <span className="text-xs font-bold text-emerald-700">{summary.present}</span>
          </div>
          <div className="px-2 py-1 rounded-md bg-white border border-surface-border flex items-center justify-between">
            <span className="text-[10px] text-text-secondary uppercase">Late</span>
            <span className="text-xs font-bold text-amber-600">{summary.late}</span>
          </div>
          <div className="px-2 py-1 rounded-md bg-white border border-surface-border flex items-center justify-between">
            <span className="text-[10px] text-text-secondary uppercase">Half</span>
            <span className="text-xs font-bold text-orange-600">{summary.halfDay}</span>
          </div>
          <div className="px-2 py-1 rounded-md bg-white border border-surface-border flex items-center justify-between">
            <span className="text-[10px] text-text-secondary uppercase">Absent</span>
            <span className="text-xs font-bold text-rose-600">{summary.absent}</span>
          </div>
          <div className="px-2 py-1 rounded-md bg-white border border-surface-border flex items-center justify-between">
            <span className="text-[10px] text-text-secondary uppercase">Leave</span>
            <span className="text-xs font-bold text-sky-600">{summary.leave}</span>
          </div>
          <div className="px-2 py-1 rounded-md bg-white border border-surface-border flex items-center justify-between">
            <span className="text-[10px] text-text-secondary uppercase">Avg</span>
            <span className="text-xs font-bold text-text-primary">{summary.avgHours}h</span>
          </div>
        </div>

        {/* Main Scrollable Area: Calendar or List */}
        <div className="flex-1 overflow-y-auto p-3.5">
          {viewMode === "CALENDAR" ? (
            <div>
              <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="text-[11px] font-semibold text-text-secondary text-center py-1">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                  <div key={`empty-${idx}`} className="h-12 rounded-lg bg-transparent" />
                ))}
                {dayEntries.map((item) => {
                  const isSelected = item.dateStr === selectedDay;
                  return (
                    <button
                      key={item.dateStr}
                      type="button"
                      onClick={() => setSelectedDay(item.dateStr)}
                      className={cn(
                        "h-12 p-1.5 rounded-lg border text-left flex flex-col justify-between transition-all",
                        getCellStyle(item),
                        isSelected && "ring-2 ring-[#1F8476] ring-offset-1"
                      )}
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-bold">{item.dayNum}</span>
                          {(item.record?.lateMinutes ?? 0) > 0 && !item.record?.regularizationId && (
                            <span title={`Late (${item.record?.lateMinutes}m)`} className="text-[9px] text-amber-700 font-semibold">
                              ⏱
                            </span>
                          )}
                        </div>
                        {item.record?.workingHours ? (
                          <span className="text-[9px] font-mono opacity-80">{item.record.workingHours}h</span>
                        ) : null}
                      </div>
                      <div className="text-[9px] leading-tight truncate w-full flex items-center justify-between gap-1">
                        <span>
                          {(() => {
                            const dbCode = (item.record as any)?.correctionCode as string | undefined;
                            if (dbCode) {
                              const u = dbCode.toUpperCase().trim();
                              if (u === "-") return "—";
                              if (u === "P" || u === "P|P") return "P|P";
                              if (u === "A" || u === "A|A") return "A|A";
                              if (u === "L" || u === "LATE") return "LATE";
                              if (u === "OD" || u === "OD|OD" || u === "TOUR" || u === "TOUR|TOUR") return "OD";
                              if (u === "WO" || u === "WO|WO") return "OFF";
                              if (u === "LWP" || u === "LWP|LWP") return "LWP|LWP";
                              if (u === "CL" || u === "CL|CL") return "CL|CL";
                              if (u === "SL" || u === "SL|SL") return "SL|SL";
                              if (u === "EL" || u === "EL|EL") return "EL|EL";
                              return dbCode;
                            }
                            if (item.holiday && !(item.holiday as any).deductEl) return "Holiday";
                            const st = item.record?.status;
                            if (st === "WEEK_OFF" || (!st && item.isWeekend)) return "OFF";
                            if (st === "PRESENT") return item.record?.lastOut ? "P|P" : "P|A";
                            if (st === "LATE") return "LATE";
                            if (st === "HALF_DAY") return "LWP|P";
                            if (st === "ABSENT") return (item.record?.lateMinutes ?? 0) > 0 ? "LWP|LWP" : "A|A";
                            if (st === "LEAVE" || item.isLeave) return "LWP|LWP";
                            if (isAutoPresent && !item.isWeekend) return "P|P";
                            const todayStr = new Date().toISOString().slice(0, 10);
                            if (!st && item.dateStr < todayStr && !item.isWeekend) return "A|A";
                            return "—";
                          })()}
                        </span>
                        {item.record?.firstIn && (
                          <span className="opacity-75 font-mono">{formatTime(item.record.firstIn)}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="border border-surface-border rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-surface-subtle text-text-secondary">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Date</th>
                    <th className="text-left px-3 py-2 font-semibold">Status</th>
                    <th className="text-left px-3 py-2 font-semibold">In</th>
                    <th className="text-left px-3 py-2 font-semibold">Out</th>
                    <th className="text-right px-3 py-2 font-semibold">Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {dayEntries.map((item) => {
                    const isSelected = item.dateStr === selectedDay;
                    return (
                      <tr
                        key={item.dateStr}
                        onClick={() => setSelectedDay(item.dateStr)}
                        className={cn(
                          "cursor-pointer hover:bg-surface-subtle/60 transition-colors",
                          isSelected && "bg-emerald-50/60"
                        )}
                      >
                        <td className="px-3 py-2 font-mono">{item.dateStr}</td>
                        <td className="px-3 py-2">
                          {item.record?.status ||
                            (item.holiday
                              ? "HOLIDAY"
                              : item.isWeekend
                              ? "OFF"
                              : isAutoPresent
                              ? "PRESENT"
                              : item.isLeave
                              ? "LEAVE"
                              : "—")}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {item.record?.firstIn ? formatTime(item.record.firstIn) : "--:--"}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {item.record?.lastOut ? formatTime(item.record.lastOut) : "--:--"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {item.record?.workingHours ? `${item.record.workingHours}h` : "--"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected-Day Detail Strip */}
        <div className="px-5 py-3.5 border-t border-surface-border bg-surface-subtle/60">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#1F8476]" />
              <span className="text-xs font-bold text-text-primary">{selectedDay}</span>
              {selectedRecord && (
                <Badge
                  variant={
                    selectedRecord.status === "LATE" || (selectedRecord.lateMinutes ?? 0) > 0
                      ? "warning"
                      : selectedRecord.status === "PRESENT"
                      ? "success"
                      : selectedRecord.status === "ABSENT"
                      ? "danger"
                      : "neutral"
                  }
                  size="sm"
                >
                  {selectedRecord.status === "LATE" || (selectedRecord.status === "PRESENT" && (selectedRecord.lateMinutes ?? 0) > 0)
                    ? "Present | Late"
                    : selectedRecord.status === "PRESENT"
                    ? "Present"
                    : selectedRecord.status.replace(/_/g, " ")}
                </Badge>
              )}
            </div>
          </div>

          {selectedRecord ? (
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-4 text-text-secondary">
                <span>
                  In: <strong className="text-text-primary font-mono">{selectedRecord.firstIn ? formatTime(selectedRecord.firstIn) : "--:--"}</strong>
                </span>
                <span>
                  Out: <strong className="text-text-primary font-mono">{selectedRecord.lastOut ? formatTime(selectedRecord.lastOut) : "--:--"}</strong>
                </span>
                <span>
                  Logged: <strong className="text-text-primary font-mono">{selectedRecord.workingHours}h</strong>
                </span>
              </div>
              {sortedPunches.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {sortedPunches.slice(0, 8).map((p) => (
                    <span
                      key={p.id}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-surface-border text-text-secondary"
                    >
                      {p.type} · {formatTime(p.time)}
                    </span>
                  ))}
                  {sortedPunches.length > 8 && (
                    <span className="text-[10px] text-text-secondary px-1 py-0.5">
                      +{sortedPunches.length - 8} more
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-text-secondary">No attendance punches recorded for this date.</p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
});
