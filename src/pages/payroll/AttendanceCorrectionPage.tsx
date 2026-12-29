import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CalendarCheck2, Search } from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { filterVisibleEmployees } from "../../lib/employeeStatus";
import { apiRequest } from "../../lib/apiClient";
import { useToast } from "../../lib/toastContext";
import { getWorkingLastSaturdays, isWeeklyOffDate } from "../../lib/holidayUtils";

type UiCode =
  | "P"
  | "A"
  | "HD"
  | "A|P"
  | "L"
  | "OD"
  | "OD|P"
  | "P|OD"
  | "OD|A"
  | "A|OD"
  | "LWP"
  | "CL"
  | "SL"
  | "EL"
  | "OH"
  | "CL|P"
  | "P|CL"
  | "CL|A"
  | "A|CL"
  | "SL|P"
  | "P|SL"
  | "SL|A"
  | "A|SL"
  | "EL|P"
  | "P|EL"
  | "EL|A"
  | "A|EL"
  | "LWP|P"
  | "P|LWP"
  | "LWP|A"
  | "A|LWP"
  | "WO"
  | "H"
  | "-";

const CODE_TO_BACKEND: Record<Exclude<UiCode, "-">, string> = {
  P: "PRESENT",
  A: "ABSENT",
  HD: "HALF_DAY",
  "A|P": "HALF_DAY",
  L: "LATE",
  OD: "PRESENT",
  "OD|P": "PRESENT",
  "P|OD": "PRESENT",
  "OD|A": "HALF_DAY",
  "A|OD": "HALF_DAY",
  LWP: "LEAVE",
  CL: "LEAVE",
  SL: "LEAVE",
  EL: "LEAVE",
  OH: "LEAVE",
  "CL|P": "HALF_DAY",
  "P|CL": "HALF_DAY",
  "CL|A": "HALF_DAY",
  "A|CL": "HALF_DAY",
  "SL|P": "HALF_DAY",
  "P|SL": "HALF_DAY",
  "SL|A": "HALF_DAY",
  "A|SL": "HALF_DAY",
  "EL|P": "HALF_DAY",
  "P|EL": "HALF_DAY",
  "EL|A": "HALF_DAY",
  "A|EL": "HALF_DAY",
  "LWP|P": "HALF_DAY",
  "P|LWP": "HALF_DAY",
  "LWP|A": "HALF_DAY",
  "A|LWP": "HALF_DAY",
  WO: "WEEK_OFF",
  H: "HOLIDAY",
};
const BACKEND_TO_CODE: Record<string, UiCode> = {
  PRESENT: "P",
  ABSENT: "A",
  HALF_DAY: "HD",
  LATE: "L",
  LEAVE: "LWP",
  WEEK_OFF: "WO",
  HOLIDAY: "H",
};

function normalizeDbCodeToUi(raw?: string | null): UiCode | null {
  if (!raw) return null;
  const u = raw.toUpperCase().trim();
  if (u === "P|P" || u === "P") return "P";
  if (u === "A|A" || u === "A") return "A";
  if (u === "LATE" || u === "L") return "L";
  if (u === "OD|OD" || u === "OD" || u === "TOUR|TOUR" || u === "TOUR") return "OD";
  if (u === "LWP|LWP" || u === "LWP") return "LWP";
  if (u === "CL|CL" || u === "CL") return "CL";
  if (u === "SL|SL" || u === "SL") return "SL";
  if (u === "EL|EL" || u === "EL") return "EL";
  if (u === "P|A" || u === "HD") return "HD";
  if (u === "A|P") return "A|P";
  if (u === "WO|WO" || u === "WO") return "WO";
  if (u === "H|H" || u === "H") return "H";
  if (u === "-") return "-";
  if (u in CODE_COLORS) return u as UiCode;
  return null;
}

const CODE_COLORS: Record<UiCode, string> = {
  P: "bg-emerald-50 text-emerald-700 border-emerald-200",
  A: "bg-rose-50 text-rose-700 border-rose-200",
  HD: "bg-amber-50 text-amber-700 border-amber-200",
  "A|P": "bg-amber-50 text-amber-700 border-amber-200",
  L: "bg-orange-50 text-orange-700 border-orange-200",
  OD: "bg-sky-50 text-sky-700 border-sky-200",
  "OD|P": "bg-sky-50 text-sky-700 border-sky-200",
  "P|OD": "bg-sky-50 text-sky-700 border-sky-200",
  "OD|A": "bg-amber-50 text-amber-700 border-amber-200",
  "A|OD": "bg-amber-50 text-amber-700 border-amber-200",
  LWP: "bg-rose-50 text-rose-700 border-rose-200",
  CL: "bg-blue-50 text-blue-700 border-blue-200",
  SL: "bg-indigo-50 text-indigo-700 border-indigo-200",
  EL: "bg-cyan-50 text-cyan-700 border-cyan-200",
  OH: "bg-teal-50 text-teal-700 border-teal-200",
  "CL|P": "bg-sky-50 text-sky-700 border-sky-200",
  "P|CL": "bg-sky-50 text-sky-700 border-sky-200",
  "CL|A": "bg-amber-50 text-amber-700 border-amber-200",
  "A|CL": "bg-amber-50 text-amber-700 border-amber-200",
  "SL|P": "bg-purple-50 text-purple-700 border-purple-200",
  "P|SL": "bg-purple-50 text-purple-700 border-purple-200",
  "SL|A": "bg-amber-50 text-amber-700 border-amber-200",
  "A|SL": "bg-amber-50 text-amber-700 border-amber-200",
  "EL|P": "bg-cyan-50 text-cyan-700 border-cyan-200",
  "P|EL": "bg-cyan-50 text-cyan-700 border-cyan-200",
  "EL|A": "bg-amber-50 text-amber-700 border-amber-200",
  "A|EL": "bg-amber-50 text-amber-700 border-amber-200",
  "LWP|P": "bg-rose-50 text-rose-700 border-rose-200",
  "P|LWP": "bg-rose-50 text-rose-700 border-rose-200",
  "LWP|A": "bg-rose-50 text-rose-700 border-rose-200",
  "A|LWP": "bg-rose-50 text-rose-700 border-rose-200",
  WO: "bg-gray-100 text-gray-600 border-gray-200",
  H: "bg-purple-50 text-purple-700 border-purple-200",
  "-": "bg-white text-gray-400 border-gray-200",
};

const PAID_HALVES = new Set(["P", "OD", "CL", "SL", "EL", "OH", "WO", "H"]);

function evaluateCodeCounts(code: UiCode): { present: number; absent: number } {
  if (code === "-") return { present: 0, absent: 0 };
  if (code === "A" || code === "LWP") return { present: 0, absent: 1 };
  if (code === "HD" || code === "A|P") return { present: 0.5, absent: 0.5 };
  if (code.includes("|")) {
    const [first, second] = code.split("|");
    let present = 0;
    let absent = 0;
    for (const h of [first, second]) {
      if (PAID_HALVES.has(h)) present += 0.5;
      else absent += 0.5;
    }
    return { present, absent };
  }
  return { present: 1, absent: 0 };
}

function getTodayIstStr(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function AttendanceCorrectionPage() {
  const navigate = useNavigate();
  const { employees: allEmployees, attendanceRecords, holidays, payroll, leaveRequests, leaveTypes, leaveBalances, shifts, settings, refreshData } = useHrms() as any;
  const employees = useMemo(() => filterVisibleEmployees(allEmployees ?? []), [allEmployees]);
  const toastCtx = useToast() as any;
  const notify = (msg: string, type: "success" | "error") => {
    if (type === "success" && typeof toastCtx?.success === "function") toastCtx.success(msg);
    else if (type === "error" && typeof toastCtx?.error === "function") toastCtx.error(msg);
    else if (typeof toastCtx?.showToast === "function") toastCtx.showToast(msg, type);
  };

  const todayIst = getTodayIstStr();
  const defaultMonth = todayIst.slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [search, setSearch] = useState("");
  const [fetchedRecords, setFetchedRecords] = useState<any[]>([]);
  const [overrides, setOverrides] = useState<Record<string, UiCode>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [pendingLeaveConfirm, setPendingLeaveConfirm] = useState<{
    employeeId: string;
    employeeName: string;
    dateStr: string;
    nextCode: UiCode;
    leaveCode: "CL" | "SL" | "EL";
    available: number;
    required: number;
  } | null>(null);
  const [includedIds, setIncludedIds] = useState<string[]>([]);
  const [filterTab, setFilterTab] = useState<"ALL" | "INCLUDED" | "HOLD">("ALL");

  useEffect(() => {
    let active = true;
    if (!Array.isArray(employees) || employees.length === 0) return;
    apiRequest<{ heldEmployeeIds?: string[] }>(`/payroll/holds?month=${selectedMonth}`)
      .then((res: any) => {
        if (!active) return;
        const held: string[] = res?.data?.heldEmployeeIds ?? res?.heldEmployeeIds ?? [];
        const heldSet = new Set(held);
        setIncludedIds(employees.map((e: any) => e.id).filter((id: string) => !heldSet.has(id)));
      })
      .catch(() => {
        if (active) setIncludedIds(employees.map((e: any) => e.id));
      });
    return () => {
      active = false;
    };
  }, [employees, selectedMonth]);

  useEffect(() => {
    let active = true;
    setFetchedRecords([]);
    setOverrides({});
    apiRequest<{ attendanceRecords?: any[] }>(`/attendance/bootstrap?month=${selectedMonth}`)
      .then((res: any) => {
        const list = res?.data?.attendanceRecords ?? res?.attendanceRecords ?? [];
        if (active && Array.isArray(list)) {
          setFetchedRecords(list);
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [selectedMonth]);

  const [yearNum, monthNum] = selectedMonth.split("-").map(Number);
  const daysInMonth = useMemo(() => {
    if (!yearNum || !monthNum) return 30;
    return new Date(yearNum, monthNum, 0).getDate();
  }, [yearNum, monthNum]);

  const monthShort = useMemo(() => {
    if (!yearNum || !monthNum) return "";
    return new Date(yearNum, monthNum - 1, 1).toLocaleString("en-IN", { month: "short" });
  }, [yearNum, monthNum]);

  const dayNumbers = useMemo(
    () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
    [daysInMonth]
  );

  const attendanceMap = useMemo(() => {
    const map: Record<string, UiCode> = {};
    const source = fetchedRecords.length > 0 ? fetchedRecords : attendanceRecords ?? [];
    for (const rec of source) {
      if (rec.date?.startsWith(selectedMonth)) {
        let code: UiCode = normalizeDbCodeToUi(rec.correctionCode) || BACKEND_TO_CODE[rec.status] || "-";
        if (!rec.correctionCode && rec.status === "ABSENT" && (rec.lateMinutes ?? 0) > 0) {
          code = "LWP";
        }
        map[`${rec.employeeId}_${rec.date}`] = code;
      }
    }
    return map;
  }, [fetchedRecords, attendanceRecords, selectedMonth]);

  const processedEmpIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of payroll ?? []) {
      if (p.month === selectedMonth) set.add(p.employeeId);
    }
    return set;
  }, [payroll, selectedMonth]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (employees ?? []).filter((emp: any) => {
      if (filterTab === "INCLUDED" && !includedIds.includes(emp.id) && !processedEmpIds.has(emp.id)) return false;
      if (filterTab === "HOLD" && (includedIds.includes(emp.id) || processedEmpIds.has(emp.id))) return false;
      if (!q) return true;
      const fullName = `${emp.firstName ?? ""} ${emp.lastName ?? ""}`.toLowerCase();
      return (
        fullName.includes(q) ||
        (emp.employeeCode ?? "").toLowerCase().includes(q)
      );
    });
  }, [employees, search, filterTab, includedIds, processedEmpIds]);

  const holidayDates = useMemo(() => {
    const set = new Set<string>();
    for (const h of holidays ?? []) {
      if (h.date && !h.deductEl) set.add(String(h.date).slice(0, 10));
    }
    return set;
  }, [holidays]);

  const leaveDateMap = useMemo(() => {
    const typeCodeById: Record<string, UiCode> = {};
    for (const lt of leaveTypes ?? []) {
      const code = String(lt.code || lt.name || "").toUpperCase();
      if (code.includes("TOUR")) typeCodeById[lt.id] = "OD";
      else if (code.includes("LWP") || code.includes("LOP") || code.includes("LOSS OF PAY")) typeCodeById[lt.id] = "LWP";
      else if (code.includes("OH") || code.includes("OPTIONAL")) typeCodeById[lt.id] = "OH";
      else if (code.includes("SL") || code.includes("SICK")) typeCodeById[lt.id] = "SL";
      else if (code.includes("EL") || code.includes("EARNED")) typeCodeById[lt.id] = "EL";
      else typeCodeById[lt.id] = "CL";
    }
    const map: Record<string, UiCode> = {};
    for (const lr of leaveRequests ?? []) {
      if (lr.status !== "APPROVED" || !lr.fromDate || !lr.toDate) continue;
      const baseCode: UiCode = typeCodeById[lr.leaveTypeId] ?? "CL";
      const code: UiCode =
        baseCode === "OD" && lr.isHalfDay
          ? "OD|P"
          : lr.isHalfDay && (baseCode === "CL" || baseCode === "SL" || baseCode === "EL" || baseCode === "LWP")
            ? (lr.halfDaySession === "AFTERNOON" ? (`P|${baseCode}` as UiCode) : (`${baseCode}|P` as UiCode))
            : baseCode;
      const start = new Date(`${String(lr.fromDate).slice(0, 10)}T00:00:00Z`);
      const end = new Date(`${String(lr.toDate).slice(0, 10)}T00:00:00Z`);
      for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        const ds = d.toISOString().slice(0, 10);
        if (ds.startsWith(selectedMonth)) {
          map[`${lr.employeeId}_${ds}`] = code;
        }
      }
    }
    return map;
  }, [leaveRequests, leaveTypes, selectedMonth]);

  const workingLastSaturdays = useMemo(() => getWorkingLastSaturdays(settings), [settings]);

  const isWeeklyOff = (emp: any, dateStr: string): boolean => {
    const empShift = (shifts ?? []).find((s: any) => s.id === emp?.shiftId) || (shifts ?? [])[0];
    return isWeeklyOffDate(dateStr, empShift, workingLastSaturdays);
  };

  const getCellCode = (emp: any, dateStr: string): UiCode => {
    const keyById = `${emp.id}_${dateStr}`;
    const keyByCode = `${emp.employeeCode}_${dateStr}`;
    const explicit =
      overrides[keyById] ??
      overrides[keyByCode] ??
      attendanceMap[keyById] ??
      attendanceMap[keyByCode] ??
      leaveDateMap[keyById] ??
      leaveDateMap[keyByCode];
    if (holidayDates.has(dateStr)) return "H";
    if (emp?.dateOfLeaving && dateStr > String(emp.dateOfLeaving).slice(0, 10)) return "-";
    if (emp?.autoPresent) {
      if (isWeeklyOff(emp, dateStr)) return "WO";
      return emp.joiningDate && dateStr < String(emp.joiningDate).slice(0, 10) ? "-" : "P";
    }
    if (explicit === "-") return "-";
    if (explicit) return explicit;
    if (emp?.joiningDate && dateStr < String(emp.joiningDate).slice(0, 10)) return "-";
    if (isWeeklyOff(emp, dateStr)) return "WO";
    return dateStr <= getTodayIstStr() ? "A" : "-";
  };

  const handleStatusChange = async (employeeId: string, dateStr: string, nextCode: UiCode) => {
    if (nextCode === "-") return;

    const upper = nextCode.toUpperCase();
    let leaveCheck: { code: "CL" | "SL" | "EL"; days: number } | null = null;
    for (const lt of ["CL", "SL", "EL"] as const) {
      if (upper === lt || upper === `${lt}|${lt}`) { leaveCheck = { code: lt, days: 1 }; break; }
      if (upper.startsWith(`${lt}|`) || upper.endsWith(`|${lt}`)) { leaveCheck = { code: lt, days: 0.5 }; break; }
    }
    if (leaveCheck) {
      const lt = (leaveTypes ?? []).find((t: any) => t.code?.toUpperCase() === leaveCheck!.code);
      const bal = lt
        ? (leaveBalances ?? []).find((b: any) => b.employeeId === employeeId && b.leaveTypeId === lt.id)
        : undefined;
      const avail = bal
        ? Math.max(0, ((bal as any).accumulated ?? 0) + (bal.allocated ?? 0) - (bal.used ?? 0) - (bal.pending ?? 0))
        : 0;
      if (avail < leaveCheck.days) {
        const empObj = (allEmployees ?? []).find((e: any) => e.id === employeeId);
        const empFullName = empObj ? `${empObj.firstName ?? ""} ${empObj.lastName ?? ""}`.trim() : "";
        setPendingLeaveConfirm({
          employeeId,
          employeeName: empFullName || empObj?.employeeCode || employeeId,
          dateStr,
          nextCode,
          leaveCode: leaveCheck.code,
          available: avail,
          required: leaveCheck.days,
        });
        return;
      }
    }

    await applyStatusChange(employeeId, dateStr, nextCode);
  };

  const applyStatusChange = async (employeeId: string, dateStr: string, nextCode: UiCode) => {
    const key = `${employeeId}_${dateStr}`;
    const backendStatus = CODE_TO_BACKEND[nextCode];

    setOverrides((prev) => ({ ...prev, [key]: nextCode }));
    setSavingKey(key);

    try {
      await apiRequest("/attendance/admin-override", {
        method: "POST",
        body: JSON.stringify({
          employeeId,
          date: dateStr,
          status: backendStatus,
          correctionCode: nextCode,
        }),
      });
      const res: any = await apiRequest(`/attendance/bootstrap?month=${selectedMonth}`).catch(() => null);
      const list = res?.data?.attendanceRecords ?? res?.attendanceRecords;
      if (Array.isArray(list)) setFetchedRecords(list);
      setOverrides((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
      if (typeof refreshData === "function") {
        await refreshData();
      }
      notify("Attendance updated", "success");
    } catch (err: any) {
      setOverrides((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
      notify(err?.message || "Failed to update attendance", "error");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/60">
            <CalendarCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-950">Attendance Correction</h1>
            <p className="text-xs text-gray-500">
              Review and correct day-wise attendance before executing monthly payroll.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-gray-200 p-0.5 bg-gray-50 text-xs">
            {(["ALL", "INCLUDED", "HOLD"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterTab(tab)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${filterTab === tab
                  ? "bg-white text-gray-950 shadow-sm"
                  : "text-gray-500 hover:text-gray-800"
                  }`}
              >
                {tab === "ALL"
                  ? `All (${(employees ?? []).length})`
                  : tab === "INCLUDED"
                    ? `Included (${includedIds.length})`
                    : `Hold (${(employees ?? []).filter((e: any) => !includedIds.includes(e.id) && !processedEmpIds.has(e.id)).length})`}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee..."
              className="pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-950/10"
            />
          </div>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => {
              setSelectedMonth(e.target.value);
              setOverrides({});
            }}
            className="px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-950/10"
          />
          <button
            type="button"
            onClick={() => {
              const unpaidIncluded = includedIds.filter((id) => !processedEmpIds.has(id));
              localStorage.setItem(
                `payroll_selected_emps_${selectedMonth}`,
                JSON.stringify(unpaidIncluded)
              );
              sessionStorage.setItem(
                `payroll_selected_emps_${selectedMonth}`,
                JSON.stringify(unpaidIncluded)
              );
              navigate(`/payroll/runs?month=${selectedMonth}&confirmed=1`);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gray-950 hover:bg-gray-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Confirm &amp; Execute Pay Run
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/90 border-b border-gray-200 text-[11px] font-semibold text-gray-600 uppercase tracking-wider">
                <th className="py-3 px-4 sticky left-0 bg-gray-50 z-10 min-w-[230px] border-r border-gray-200">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={
                        filteredEmployees.length > 0 &&
                        filteredEmployees.every((e: any) => includedIds.includes(e.id) || processedEmpIds.has(e.id))
                      }
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const selectableIds = filteredEmployees
                          .filter((emp: any) => !processedEmpIds.has(emp.id))
                          .map((emp: any) => emp.id);
                        if (selectableIds.length === 0) return;
                        setIncludedIds((prev) => {
                          const set = new Set(prev);
                          if (checked) selectableIds.forEach((id: string) => set.add(id));
                          else selectableIds.forEach((id: string) => set.delete(id));
                          return Array.from(set);
                        });
                        apiRequest("/payroll/holds", {
                          method: "POST",
                          body: JSON.stringify({
                            month: selectedMonth,
                            employeeIds: selectableIds,
                            hold: !checked,
                          }),
                        }).catch(() => { });
                      }}
                      className="rounded border-gray-300 text-gray-950 focus:ring-gray-950/20 w-4 h-4 cursor-pointer accent-gray-950"
                      title="Include/Hold all employees for payroll"
                    />
                    <span>Employee ({includedIds.length}/{(employees ?? []).length})</span>
                  </div>
                </th>
                {dayNumbers.map((d) => (
                  <th key={d} className="py-3 px-1.5 text-center min-w-[84px]">
                    {String(d).padStart(2, "0")} {monthShort}
                  </th>
                ))}
                <th className="py-3 px-3 text-center bg-emerald-50/60 text-emerald-700 border-l border-gray-200">
                  Present
                </th>
                <th className="py-3 px-3 text-center bg-rose-50/60 text-rose-700">
                  Absent
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {filteredEmployees.map((emp: any) => {
                let presentCount = 0;
                let absentCount = 0;
                for (const d of dayNumbers) {
                  const dateStr = `${selectedMonth}-${String(d).padStart(2, "0")}`;
                  const isPreJoining = Boolean(
                    emp?.joiningDate && dateStr < String(emp.joiningDate).slice(0, 10)
                  );
                  const c = isPreJoining ? "-" : getCellCode(emp, dateStr);
                  const counts = evaluateCodeCounts(c);
                  presentCount += counts.present;
                  absentCount += counts.absent;
                }

                return (
                  <tr
                    key={emp.id}
                    className={`hover:bg-gray-50/60 ${!processedEmpIds.has(emp.id) && !includedIds.includes(emp.id) ? "opacity-50" : ""
                      }`}
                  >
                    <td className="py-2.5 px-4 sticky left-0 bg-white z-10 border-r border-gray-200">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={includedIds.includes(emp.id)}
                          disabled={processedEmpIds.has(emp.id)}
                          onChange={() => {
                            const currentlyIncluded = includedIds.includes(emp.id);
                            setIncludedIds((prev) =>
                              currentlyIncluded
                                ? prev.filter((id) => id !== emp.id)
                                : [...prev, emp.id]
                            );
                            apiRequest("/payroll/holds", {
                              method: "POST",
                              body: JSON.stringify({
                                month: selectedMonth,
                                employeeIds: [emp.id],
                                hold: currentlyIncluded,
                              }),
                            }).catch(() => { });
                          }}
                          className="mt-1 rounded border-gray-300 text-gray-950 focus:ring-gray-950/20 w-4 h-4 cursor-pointer accent-gray-950"
                          title={
                            processedEmpIds.has(emp.id)
                              ? "Payroll already processed for this month"
                              : includedIds.includes(emp.id)
                                ? "Included in payroll"
                                : "On Hold"
                          }
                        />
                        <div>
                          <div className="font-medium text-gray-900 flex items-center gap-1.5">
                            {emp.firstName} {emp.lastName}
                            {processedEmpIds.has(emp.id) && (
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                PAID
                              </span>
                            )}
                            {!processedEmpIds.has(emp.id) && !includedIds.includes(emp.id) && (
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                HOLD
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-gray-500">{emp.employeeCode}</div>
                          <div className="text-[10px] font-medium text-gray-600 mt-0.5">
                            Total: {daysInMonth} &bull; Present: <span className="text-emerald-700">{presentCount}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    {dayNumbers.map((d) => {
                      const dateStr = `${selectedMonth}-${String(d).padStart(2, "0")}`;
                      const isPreJoining = Boolean(
                        emp?.joiningDate && dateStr < String(emp.joiningDate).slice(0, 10)
                      );
                      const isSunday =
                        Boolean(yearNum && monthNum) &&
                        new Date(yearNum, monthNum - 1, d).getDay() === 0;
                      const code = isPreJoining ? "-" : getCellCode(emp, dateStr);
                      const key = `${emp.id}_${dateStr}`;

                      return (
                        <td key={d} className="py-2 px-1 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className="text-[9px] font-medium text-gray-400">
                              {String(d).padStart(2, "0")} {monthShort}
                            </span>
                            {isSunday && !isPreJoining && code === "WO" ? (
                              <span
                                className={`inline-flex items-center justify-center w-12 text-[11px] font-semibold rounded-md border px-1 py-1 ${CODE_COLORS.WO}`}
                              >
                                WO
                              </span>
                            ) : (
                              <select
                                value={code}
                                disabled={savingKey === key || Boolean(emp?.autoPresent)}
                                title={emp?.autoPresent ? "Auto-Present enabled for this employee" : undefined}
                                onChange={(e) =>
                                  handleStatusChange(emp.id, dateStr, e.target.value as UiCode)
                                }
                                className={`w-[78px] text-[11px] font-semibold rounded-md border px-1 py-1 cursor-pointer focus:outline-none focus:ring-1 focus:ring-gray-950/20 text-center disabled:opacity-75 disabled:cursor-not-allowed ${CODE_COLORS[code] || CODE_COLORS["-"]}`}
                              >
                                <option value="-" className="bg-white text-gray-900">-</option>
                                <option value="P" className="bg-white text-gray-900">P|P</option>
                                <option value="OD" className="bg-white text-gray-900">OD</option>
                                <option value="OD|P" className="bg-white text-gray-900">OD|P</option>
                                <option value="P|OD" className="bg-white text-gray-900">P|OD</option>
                                <option value="A" className="bg-white text-gray-900">A|A</option>
                                <option value="HD" className="bg-white text-gray-900">P|A</option>
                                <option value="A|P" className="bg-white text-gray-900">A|P</option>
                                <option value="L" className="bg-white text-gray-900">LATE</option>
                                <option value="CL" className="bg-white text-gray-900">CL|CL</option>
                                <option value="CL|P" className="bg-white text-gray-900">CL|P</option>
                                <option value="P|CL" className="bg-white text-gray-900">P|CL</option>
                                <option value="CL|A" className="bg-white text-gray-900">CL|A</option>
                                <option value="A|CL" className="bg-white text-gray-900">A|CL</option>
                                <option value="SL" className="bg-white text-gray-900">SL|SL</option>
                                <option value="SL|P" className="bg-white text-gray-900">SL|P</option>
                                <option value="P|SL" className="bg-white text-gray-900">P|SL</option>
                                <option value="SL|A" className="bg-white text-gray-900">SL|A</option>
                                <option value="A|SL" className="bg-white text-gray-900">A|SL</option>
                                <option value="EL" className="bg-white text-gray-900">EL|EL</option>
                                <option value="EL|P" className="bg-white text-gray-900">EL|P</option>
                                <option value="P|EL" className="bg-white text-gray-900">P|EL</option>
                                <option value="EL|A" className="bg-white text-gray-900">EL|A</option>
                                <option value="A|EL" className="bg-white text-gray-900">A|EL</option>
                                <option value="OH" className="bg-white text-gray-900">OH</option>
                                <option value="LWP" className="bg-white text-gray-900">LWP|LWP</option>
                                <option value="LWP|P" className="bg-white text-gray-900">LWP|P</option>
                                <option value="P|LWP" className="bg-white text-gray-900">P|LWP</option>
                                <option value="LWP|A" className="bg-white text-gray-900">LWP|A</option>
                                <option value="A|LWP" className="bg-white text-gray-900">A|LWP</option>
                                <option value="WO" className="bg-white text-gray-900">WO</option>
                                <option value="H" className="bg-white text-gray-900">H</option>
                              </select>
                            )}
                          </div>
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-center font-semibold text-emerald-700 border-l border-gray-200">
                      {presentCount}
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold text-rose-700">
                      {absentCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {pendingLeaveConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl border border-gray-200 overflow-hidden">
            <div className="flex items-start gap-3 p-5 border-b border-gray-100 bg-amber-50/60">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 font-bold text-lg">
                !
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  Insufficient {pendingLeaveConfirm.leaveCode} Leave Balance
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  <span className="font-medium text-gray-900">{pendingLeaveConfirm.employeeName}</span> does not have enough{" "}
                  <span className="font-medium text-gray-900">{pendingLeaveConfirm.leaveCode}</span> balance for{" "}
                  <span className="font-medium text-gray-900">{pendingLeaveConfirm.dateStr}</span>.
                </p>
              </div>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-gray-50 border border-gray-200 p-3">
                  <div className="text-xs text-gray-500">Available Balance</div>
                  <div className="mt-0.5 text-base font-semibold text-rose-600">
                    {pendingLeaveConfirm.available} day{pendingLeaveConfirm.available === 1 ? "" : "s"}
                  </div>
                </div>
                <div className="rounded-lg bg-gray-50 border border-gray-200 p-3">
                  <div className="text-xs text-gray-500">Required</div>
                  <div className="mt-0.5 text-base font-semibold text-gray-900">
                    {pendingLeaveConfirm.required} day{pendingLeaveConfirm.required === 1 ? "" : "s"}
                  </div>
                </div>
              </div>
              <p className="text-xs text-gray-500">
                Do you still want to override and deduct this leave from the employee&apos;s account?
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-gray-50 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setPendingLeaveConfirm(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const item = pendingLeaveConfirm;
                  setPendingLeaveConfirm(null);
                  await applyStatusChange(item.employeeId, item.dateStr, item.nextCode);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-amber-600 rounded-lg hover:bg-amber-700"
              >
                Proceed Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
