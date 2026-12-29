import React, { useState } from "react";
import {
  CalendarRange,
  Clock,
  Plus,
  Users,
  Edit,
  Trash2,
  ShieldAlert,
  ArrowRightLeft,
  CheckCircle2,
  Calendar,
  AlertCircle,
  Info,
  Sparkles,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { Shift, Employee } from "../../types/hrms";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Modal } from "../../components/ui/Modal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { useToast } from "../../lib/toastContext";
import { AttendancePolicySettingsView, LastSaturdayScheduleCard } from "./components/AttendancePolicySettingsView";
import {
  DEFAULT_WEEKDAY_SCHEDULES,
  formatShiftClock12,
  getLastSaturdayOfMonthStr,
  getWorkingLastSaturdays,
} from "../../lib/holidayUtils";

export function ShiftsPage() {
  const { shifts, employees, designations, settings, updateSettings, addShift, updateShift, deleteShift, updateEmployee } = useHrms();
  const { user } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();

  const role = user?.role || "EMPLOYEE";
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const isManager = role === "MANAGER";
  const isEmployee = role === "EMPLOYEE";

  const existingPolicy = (settings as unknown as {
    attendancePolicy?: {
      lateMarkAllowedTill?: string;
      daySchedules?: Record<string, { enabled: boolean; startTime: string; endTime: string }>;
    };
  })?.attendancePolicy;

  const ZERO_DAY_SCHEDULES = DEFAULT_WEEKDAY_SCHEDULES;
  const workingLastSats = getWorkingLastSaturdays(settings);
  const nowDate = new Date();
  const currentLastSat = getLastSaturdayOfMonthStr(nowDate.getFullYear(), nowDate.getMonth());
  const isCurrentLastSatWorking = Boolean(currentLastSat && workingLastSats.includes(currentLastSat));

  const [gracePeriodMins, setGracePeriodMins] = useState(settings?.gracePeriodMinutes ?? 0);
  const [lateMarkAllowedTill, setLateMarkAllowedTill] = useState(existingPolicy?.lateMarkAllowedTill ?? "");
  const [daySchedules, setDaySchedules] = useState<Record<string, { enabled: boolean; startTime: string; endTime: string }>>(
    existingPolicy?.daySchedules ?? ZERO_DAY_SCHEDULES
  );

  // Current employee & direct reports
  const currentEmployee =
    employees.find(
      (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
    ) ||
    employees.find((e) => e.email === user?.email) ||
    employees[0];

  const directReports = employees.filter(
    (e) =>
      e.managerId === currentEmployee?.id ||
      e.managerId === user?.employeeId ||
      (currentEmployee &&
        e.departmentId === currentEmployee.departmentId &&
        e.id !== currentEmployee.id)
  );

  // Modals state
  const [deletingShift, setDeletingShift] = useState<Shift | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [reassigningEmployee, setReassigningEmployee] = useState<Employee | null>(null);
  const [selectedShiftForReassign, setSelectedShiftForReassign] = useState<string>(shifts[0]?.id || "");

  // Shift Form state
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [startTime, setStartTime] = useState("09:30");
  const [endTime, setEndTime] = useState("18:30");
  const [graceMinutes, setGraceMinutes] = useState(15);
  const [halfDayThresholdHours, setHalfDayThresholdHours] = useState(4.5);

  const DAY_ORDER = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

  const deriveWorkDays = (schedules: Record<string, { enabled: boolean; startTime: string; endTime: string }>) => {
    const enabled = DAY_ORDER.filter((d) => schedules[d]?.enabled);
    return enabled.length > 0 ? enabled : ["MON", "TUE", "WED", "THU", "FRI"];
  };

  const formatLateTillLabel = (hhmm?: string | null) => {
    if (!hhmm || !/^\d{1,2}:\d{2}/.test(hhmm)) return "No upper cutoff";
    const [h, m] = hhmm.split(":").map(Number);
    const period = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
  };

  const handleCreate = () => {
    if (!name.trim() || !code.trim()) return;
    const normalizedCode = code.trim().toUpperCase();
    if (shifts.some((s) => s.code.toUpperCase() === normalizedCode)) {
      toastError(`Shift code "${normalizedCode}" already exists. Use a unique code or edit the existing shift.`);
      return;
    }
    addShift({
      name: name.trim(),
      code: normalizedCode,
      startTime,
      endTime,
      graceMinutes: Number(graceMinutes),
      halfDayThresholdHours: Number(halfDayThresholdHours),
      workDays: deriveWorkDays(daySchedules),
      lateMarkAllowedTill: lateMarkAllowedTill || null,
      daySchedules,
    });
    toastSuccess(`New shift policy "${name}" created.`);
    setName("");
    setCode("");
    setIsAddOpen(false);
  };

  const handleUpdate = () => {
    if (!editingShift) return;
    updateShift(editingShift.id, {
      name,
      code: code.toUpperCase(),
      startTime,
      endTime,
      graceMinutes: Number(graceMinutes),
      halfDayThresholdHours: Number(halfDayThresholdHours),
      workDays: deriveWorkDays(daySchedules),
      lateMarkAllowedTill: lateMarkAllowedTill || null,
      daySchedules,
    });
    toastSuccess(`Shift policy "${name}" updated.`);
    setEditingShift(null);
  };

  const handleReassignShift = () => {
    if (!reassigningEmployee || !selectedShiftForReassign) return;
    updateEmployee(reassigningEmployee.id, { shiftId: selectedShiftForReassign });
    const targetShift = shifts.find((s) => s.id === selectedShiftForReassign);
    toastSuccess(
      `Reassigned ${reassigningEmployee.firstName} ${reassigningEmployee.lastName} to ${targetShift?.name || "new shift"}.`
    );
    setReassigningEmployee(null);
  };

  const myShift = shifts.find((s) => s.id === currentEmployee?.shiftId) || shifts[0];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            {isAdmin && "Enterprise Shift Policies & Master Rostering"}
            {isManager && "Team Shift Scheduling & Rostering"}
            {isEmployee && "My Shift Schedule & Timing Rules"}
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            {isAdmin &&
              "Configure global shift timings, grace period buffers, and half-day thresholds across all operating units."}
            {isManager &&
              "Manage roster assignments for your direct reports and inspect standard shift timing policies."}
            {isEmployee &&
              "Review your daily expected working hours, morning grace period allowance, and overtime parameters."}
          </p>
        </div>

        {isAdmin && (
          <Button
            onClick={() => {
              setName("");
              setCode("");
              setStartTime("10:00");
              setEndTime("19:00");
              setGraceMinutes(settings?.gracePeriodMinutes ?? 5);
              setHalfDayThresholdHours(4.5);
              setLateMarkAllowedTill(existingPolicy?.lateMarkAllowedTill ?? "");
              setDaySchedules(existingPolicy?.daySchedules ?? ZERO_DAY_SCHEDULES);
              setIsAddOpen(true);
            }}
            variant="primary"
            size="md"
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Add Shift Policy
          </Button>
        )}
      </div>

      {/* Employee Personal Active Shift Banner */}
      {isEmployee && myShift && (
        <div className="p-5 sm:p-6 rounded-3xl border border-[#DDE3EA] bg-white shadow-[0_2px_16px_rgba(3,45,66,0.03)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#A3E635]/20 text-[#111312] border border-[#80B6A1]/30 flex items-center justify-center font-bold text-lg shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#111312]">
                  Your Assigned Active Shift
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Active Today
                </span>
              </div>
              <h2 className="text-lg font-bold text-[#1B2430] mt-0.5">
                {myShift.name} ({myShift.code})
              </h2>
              <p className="text-xs text-[#4B5D6B] mt-0.5 font-mono">
                Mon &amp; Fri: {formatShiftClock12(myShift.daySchedules?.MON?.startTime || "10:00")} – {formatShiftClock12(myShift.daySchedules?.MON?.endTime || "19:30")} · Tue–Thu: {formatShiftClock12(myShift.daySchedules?.TUE?.startTime || "10:00")} – {formatShiftClock12(myShift.daySchedules?.TUE?.endTime || "19:00")} · Sat: {formatShiftClock12(myShift.daySchedules?.SAT?.startTime || "10:00")} – {formatShiftClock12(myShift.daySchedules?.SAT?.endTime || "18:00")}
              </p>
              <p className="text-[11px] text-[#697586] mt-1">
                Weekly Off: <strong>Every Sunday</strong> &amp; <strong>Last Saturday</strong>{" "}
                {currentLastSat && (
                  <span
                    className={`ml-1 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      isCurrentLastSatWorking
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    This Month Last Sat ({currentLastSat}): {isCurrentLastSatWorking ? "Working" : "Off"}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs shrink-0 w-full sm:w-auto">
            <div className="p-3 bg-white rounded-lg border border-[#DDE3EA]">
              <span className="text-[#697586] block text-[11px]">Grace Buffer:</span>
              <span className="font-bold text-emerald-700">{myShift.graceMinutes} Minutes</span>
            </div>
            <div className="p-3 bg-white rounded-lg border border-[#DDE3EA]">
              <span className="text-[#697586] block text-[11px]">Half-Day Min:</span>
              <span className="font-bold text-[#1B2430]">{myShift.halfDayThresholdHours} Hours</span>
            </div>
          </div>
        </div>
      )}

      {/* Manager Direct Reports Shift Allocation Table */}
      {isManager && (
        <div className="bg-white rounded-xl border border-[#DDE3EA] shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden space-y-3 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#DDE3EA]">
            <div>
              <h3 className="text-sm font-bold text-[#1B2430] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#111312]" />
                <span>Direct Reports Shift Rostering ({directReports.length} Members)</span>
              </h3>
              <p className="text-xs text-[#697586] mt-0.5">
                Reassign shifts for rotational on-call coverage or client support schedules.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                  <th className="py-3 px-3">Team Member</th>
                  <th className="py-3 px-3">Designation</th>
                  <th className="py-3 px-3">Current Assigned Shift</th>
                  <th className="py-3 px-3">Standard Timings</th>
                  <th className="py-3 px-3">Grace Buffer</th>
                  <th className="py-3 px-3 text-right">Roster Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE3EA]">
                {directReports.map((dr) => {
                  const empShift = shifts.find((s) => s.id === dr.shiftId) || shifts[0];
                  const desig = designations.find((d) => d.id === dr.designationId);

                  return (
                    <tr key={dr.id} className="hover:bg-[#F7F9FB]/60 transition-colors">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {dr.avatar ? (
                            <img
                              src={dr.avatar}
                              alt={dr.firstName}
                              className="w-7 h-7 rounded-full object-cover border border-[#DDE3EA]"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-[#111312]/10 text-[#111312] font-bold text-xs flex items-center justify-center">
                              {dr.firstName[0]}
                            </div>
                          )}
                          <div>
                            <span className="font-semibold text-[#1B2430]">
                              {dr.firstName} {dr.lastName}
                            </span>
                            <span className="text-[#697586] text-[11px] block">{dr.employeeCode}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-[#4B5D6B] font-medium">
                        {desig?.title || "Team Member"}
                      </td>

                      <td className="py-3 px-3">
                        <Badge
                          variant="neutral"
                          size="sm"
                          className="font-bold bg-[#111312]/10 text-[#111312] border border-[#111312]/30"
                        >
                          {empShift?.name} ({empShift?.code})
                        </Badge>
                      </td>

                      <td className="py-3 px-3 font-mono text-[#1B2430] font-semibold">
                        {empShift?.startTime} – {empShift?.endTime}
                      </td>

                      <td className="py-3 px-3 text-emerald-700 font-semibold">
                        {empShift?.graceMinutes} Mins
                      </td>

                      <td className="py-3 px-3 text-right">
                        <Button
                          onClick={() => {
                            setReassigningEmployee(dr);
                            setSelectedShiftForReassign(dr.shiftId || shifts[0]?.id || "");
                          }}
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs px-2.5 text-[#111312] hover:bg-[#111312]/5 border-[#111312]/30 font-semibold"
                          leftIcon={<ArrowRightLeft className="w-3 h-3" />}
                        >
                          Reassign
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isAdmin && <LastSaturdayScheduleCard />}

      {/* Corporate Shift Policies Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#697586]">
            {isAdmin ? "Defined Shift Templates" : "Corporate Shift Policy Catalog"}
          </h3>
          <span className="text-xs text-[#697586] font-semibold">
            {shifts.length} Policies Configured
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {shifts.map((shift) => {
            const assignedCount = employees.filter((e) => e.shiftId === shift.id).length;
            const isUserShift = currentEmployee?.shiftId === shift.id;

            return (
              <div
                key={shift.id}
                className={`bg-white rounded-xl border p-4 sm:p-5 flex flex-col justify-between space-y-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-all ${
                  isUserShift
                    ? "border-[#111312] ring-2 ring-[#111312]/10"
                    : "border-[#DDE3EA] hover:border-[#b8c2cc]"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#1B2430]">{shift.name}</h4>
                      <Badge variant="neutral" size="sm" className="mt-1 font-mono text-[10px]">
                        {shift.code}
                      </Badge>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setEditingShift(shift);
                            setName(shift.name);
                            setCode(shift.code);
                            setStartTime(shift.startTime);
                            setEndTime(shift.endTime);
                            setGraceMinutes(shift.graceMinutes);
                            setHalfDayThresholdHours(shift.halfDayThresholdHours);
                            setLateMarkAllowedTill(
                              shift.lateMarkAllowedTill ?? existingPolicy?.lateMarkAllowedTill ?? ""
                            );
                            setDaySchedules(
                              shift.daySchedules ?? existingPolicy?.daySchedules ?? ZERO_DAY_SCHEDULES
                            );
                          }}
                          className="p-1.5 text-[#697586] hover:text-[#1B2430] hover:bg-[#F7F9FB] rounded-lg transition-colors border border-[#DDE3EA]"
                          title="Edit Shift Policy"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeletingShift(shift)}
                          className="p-1.5 text-[#697586] hover:text-[#C62828] hover:bg-[#FCE8E6] rounded-lg transition-colors border border-[#DDE3EA]"
                          title="Delete Shift Policy"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl space-y-1.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-[#697586] font-medium">Mon &amp; Fri</span>
                      <span className="font-bold text-[#1B2430] font-mono">
                        {formatShiftClock12(shift.daySchedules?.MON?.startTime || "10:00")} – {formatShiftClock12(shift.daySchedules?.FRI?.endTime || "19:30")}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#697586] font-medium">Tue – Thu</span>
                      <span className="font-bold text-[#1B2430] font-mono">
                        {formatShiftClock12(shift.daySchedules?.TUE?.startTime || "10:00")} – {formatShiftClock12(shift.daySchedules?.TUE?.endTime || "19:00")}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#697586] font-medium">Saturday</span>
                      <span className="font-bold text-[#1B2430] font-mono">
                        {formatShiftClock12(shift.daySchedules?.SAT?.startTime || "10:00")} – {formatShiftClock12(shift.daySchedules?.SAT?.endTime || "18:00")}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-[#DDE3EA]">
                      <span className="text-[#697586] font-medium">Weekly Off</span>
                      <span className="font-semibold text-slate-700">Sun &amp; Last Sat</span>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#697586]">Grace Buffer:</span>
                      <span className="font-semibold text-emerald-700">
                        {shift.graceMinutes} Minutes
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#697586]">Late Mark Till:</span>
                      <span className="font-semibold text-[#1B2430] font-mono">
                        {formatLateTillLabel(shift.lateMarkAllowedTill ?? existingPolicy?.lateMarkAllowedTill)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#697586]">Half-Day Threshold:</span>
                      <span className="font-semibold text-[#1B2430]">
                        {shift.halfDayThresholdHours} Hours
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#697586]">Rostered Staff:</span>
                      <span className="font-bold text-[#1B2430]">{assignedCount} Members</span>
                    </div>
                  </div>
                </div>

                {isUserShift && (
                  <div className="pt-2 border-t border-[#DDE3EA] flex items-center gap-1.5 text-[11px] font-bold text-[#111312]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Your Current Working Shift</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add / Edit Shift Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          isOpen={isAddOpen || !!editingShift}
          onClose={() => {
            setIsAddOpen(false);
            setEditingShift(null);
          }}
          title={editingShift ? "Edit Shift Policy" : "Create New Shift Policy"}
          size="xl"
          description="Define shift parameters, start/end hours, and late punch grace periods."
        >
          <div className="space-y-4">
            <Input
              label="Shift Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Afternoon Support Shift"
              required
            />
            <Input
              label="Shift Code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. AFT-01"
              required
            />
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Shift Start Time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
              <Input
                label="Shift End Time"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Grace Minutes Buffer"
                type="number"
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(Number(e.target.value))}
              />
              <Input
                label="Half-Day Min Hours"
                type="number"
                value={halfDayThresholdHours}
                onChange={(e) => setHalfDayThresholdHours(Number(e.target.value))}
              />
            </div>

            <div className="pt-2 border-t border-[#DDE3EA] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[#111312]">Day-Wise Shift Timings</span>
                  <button
                    type="button"
                    onClick={() => {
                      const mon = daySchedules.MON || { enabled: true, startTime, endTime };
                      setDaySchedules((prev) => ({
                        ...prev,
                        TUE: { ...mon },
                        WED: { ...mon },
                        THU: { ...mon },
                        FRI: { ...mon },
                      }));
                    }}
                    className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-[#F7F9FB] hover:bg-[#DDE3EA] border border-[#DDE3EA] text-[#111312] cursor-pointer"
                  >
                    Copy Mon → Tue–Fri
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const mon = daySchedules.MON || { enabled: true, startTime, endTime };
                      setDaySchedules((prev) => ({
                        ...prev,
                        TUE: { ...mon },
                        WED: { ...mon },
                        THU: { ...mon },
                        FRI: { ...mon },
                        SAT: { ...mon },
                      }));
                    }}
                    className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-[#F7F9FB] hover:bg-[#DDE3EA] border border-[#DDE3EA] text-[#111312] cursor-pointer"
                  >
                    Copy Mon → Sat
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="font-medium text-[#111312] whitespace-nowrap">Late Mark Till:</label>
                  <select
                    value={lateMarkAllowedTill}
                    onChange={(e) => setLateMarkAllowedTill(e.target.value)}
                    className="h-8 px-2 text-xs border border-[#DDE3EA] rounded-lg bg-[#F7F9FB] font-mono"
                  >
                    <option value="">None</option>
                    <option value="09:30">09:30 AM</option>
                    <option value="10:00">10:00 AM</option>
                    <option value="10:15">10:15 AM</option>
                    <option value="10:30">10:30 AM</option>
                    <option value="10:45">10:45 AM</option>
                    <option value="11:00">11:00 AM</option>
                    <option value="11:30">11:30 AM</option>
                    <option value="12:00">12:00 PM</option>
                    <option value="12:30">12:30 PM</option>
                    <option value="13:00">01:00 PM</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const).map((day) => {
                  const cfg = daySchedules[day] || { enabled: false, startTime: "00:00", endTime: "00:00" };
                  return (
                    <div key={day} className="p-2.5 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#111312] w-8">{day}</span>
                        <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.enabled}
                            onChange={(e) =>
                              setDaySchedules((prev) => ({
                                ...prev,
                                [day]: { ...cfg, enabled: e.target.checked },
                              }))
                            }
                          />
                          <span>{cfg.enabled ? "On" : "Off"}</span>
                        </label>
                      </div>
                      {cfg.enabled && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="time"
                            value={cfg.startTime}
                            onChange={(e) =>
                              setDaySchedules((prev) => ({
                                ...prev,
                                [day]: { ...cfg, startTime: e.target.value },
                              }))
                            }
                            className="h-8 px-2 text-xs border border-[#DDE3EA] rounded-lg bg-white font-mono"
                          />
                          <span className="text-[#697586]">–</span>
                          <input
                            type="time"
                            value={cfg.endTime}
                            onChange={(e) =>
                              setDaySchedules((prev) => ({
                                ...prev,
                                [day]: { ...cfg, endTime: e.target.value },
                              }))
                            }
                            className="h-8 px-2 text-xs border border-[#DDE3EA] rounded-lg bg-white font-mono"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 flex items-center justify-between gap-2.5">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => {
                  setName("General Corporate Shift");
                  setCode("GEN-01");
                  setStartTime("10:00");
                  setEndTime("19:00");
                  setGraceMinutes(5);
                  setHalfDayThresholdHours(4.5);
                  setLateMarkAllowedTill("11:00");
                  setDaySchedules({
                    MON: { enabled: true, startTime: "10:00", endTime: "19:30" },
                    TUE: { enabled: true, startTime: "10:00", endTime: "19:00" },
                    WED: { enabled: true, startTime: "10:00", endTime: "19:00" },
                    THU: { enabled: true, startTime: "10:00", endTime: "19:00" },
                    FRI: { enabled: true, startTime: "10:00", endTime: "19:30" },
                    SAT: { enabled: true, startTime: "10:00", endTime: "18:00" },
                    SUN: { enabled: false, startTime: "00:00", endTime: "00:00" },
                  });
                }}
              >
                Load Default Template
              </Button>
              <div className="flex items-center gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsAddOpen(false);
                    setEditingShift(null);
                  }}
                >
                  Cancel
                </Button>
              <Button
                variant="primary"
                size="sm"
                className="bg-[#111312] hover:bg-[#16665b] text-white font-bold"
                onClick={() => {
                  if (editingShift) handleUpdate();
                  else handleCreate();
                }}
              >
                Save Shift Policy
              </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Reassign Shift Modal (Manager & Admin) */}
      {reassigningEmployee && (
        <Modal
          isOpen={!!reassigningEmployee}
          onClose={() => setReassigningEmployee(null)}
          title={`Reassign Shift — ${reassigningEmployee.firstName} ${reassigningEmployee.lastName}`}
          description={`Update shift schedule for ${reassigningEmployee.employeeCode}.`}
        >
          <div className="space-y-4">
            <div className="p-3 bg-[#F7F9FB] rounded-lg border border-[#DDE3EA] text-xs space-y-1">
              <div>
                <span className="text-[#697586]">Staff Member: </span>
                <span className="font-bold text-[#1B2430]">
                  {reassigningEmployee.firstName} {reassigningEmployee.lastName} ({reassigningEmployee.employeeCode})
                </span>
              </div>
              <div>
                <span className="text-[#697586]">Designation: </span>
                <span className="font-semibold text-[#1B2430]">
                  {designations.find((d) => d.id === reassigningEmployee.designationId)?.title || "Staff"}
                </span>
              </div>
            </div>

            <Select
              label="Select New Shift Schedule"
              value={selectedShiftForReassign}
              onChange={(e) => setSelectedShiftForReassign(e.target.value)}
              options={shifts.map((s) => ({
                label: `${s.name} (${s.code}) — ${s.startTime} to ${s.endTime}`,
                value: s.id,
              }))}
            />

            <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Shift changes reflect immediately in biometric attendance tracking.</span>
            </div>

            <div className="pt-3 flex justify-end gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setReassigningEmployee(null)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="bg-[#111312] hover:bg-[#16665b] text-white font-bold"
                onClick={handleReassignShift}
              >
                Confirm Shift Roster
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {isAdmin && <AttendancePolicySettingsView />}
      <ConfirmDialog
        isOpen={Boolean(deletingShift)}
        onClose={() => setDeletingShift(null)}
        onConfirm={() => {
          const target = deletingShift;
          setDeletingShift(null);
          if (target) void deleteShift(target.id);
        }}
        title="Delete Shift"
        description={`Delete shift "${deletingShift?.name || ""}" (${deletingShift?.code || ""})?`}
        confirmText="Delete Shift"
        variant="danger"
      />
    </div>
  );
}