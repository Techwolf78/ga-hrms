import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiRequest } from "../../lib/apiClient";
import {
  Receipt,
  CheckCircle2,
  Calendar,
  Users,
  Coins,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useToast } from "../../lib/toastContext";
import { filterVisibleEmployees } from "../../lib/employeeStatus";
import { Employee } from "../../types/hrms";
import { Button } from "../../components/ui/Button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import {
  formatINR,
  formatCompactINR,
  calculateSalaryComponents,
} from "../../lib/utils";

export function PayrollRunPage() {
  const {
    employees: allEmployees,
    salaryStructures,
    attendanceRecords,
    payroll,
    processPayrollRun,
  } = useHrms() as any;
  const employees = useMemo(
    () => filterVisibleEmployees((allEmployees ?? []) as Employee[]),
    [allEmployees],
  );
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [selectedMonth, setSelectedMonth] = useState(
    searchParams.get("month") || "2026-11",
  );
  const isAttendanceConfirmed = searchParams.get("confirmed") === "1";
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>(() => {
    const visibleIds = new Set(employees.map((e: any) => e.id));
    const saved = sessionStorage.getItem(
      `payroll_selected_emps_${searchParams.get("month") || "2026-11"}`,
    );
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed))
          return parsed.filter((id: string) => visibleIds.has(id));
      } catch {}
    }
    return employees.map((e: any) => e.id);
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [previewRows, setPreviewRows] = useState<Record<string, any> | null>(
    null,
  );
  const [customIncentives, setCustomIncentives] = useState<
    Record<string, number>
  >({});
  const [customTds, setCustomTds] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    apiRequest<{ rows: Array<Record<string, any>> }>(
      `/payroll/preview?month=${selectedMonth}`,
    )
      .then((res) => {
        if (!active || !res?.rows) return;
        const map: Record<string, any> = {};
        for (const r of res.rows) {
          map[r.employeeId] = r;
        }
        setPreviewRows(map);
      })
      .catch(() => {
        if (active) setPreviewRows(null);
      });
    return () => {
      active = false;
    };
  }, [selectedMonth]);

  const [yearStr, monthStr] = selectedMonth.split("-");
  const monthDays =
    new Date(Number(yearStr), Number(monthStr), 0).getDate() || 30;

  // Helper to compute full payroll breakdown (prefers backend /payroll/preview, falls back to local)
  const getEmployeePayrollComponents = (emp: (typeof employees)[0]) => {
    const backendRow = previewRows?.[emp.id];
    if (backendRow) {
      return {
        ctc: backendRow.ctc,
        gross: backendRow.gross,
        monthDays: backendRow.monthDays,
        presentDays: backendRow.presentDays,
        payableAsPerAttendance: backendRow.payableAsPerAttendance,
        basic: backendRow.basic,
        hra: backendRow.hra,
        specialAllowance: backendRow.specialAllowance,
        incentive: backendRow.incentive,
        grossSalary: backendRow.grossSalary,
        pt: backendRow.pt,
        esic: backendRow.esic,
        pf: backendRow.pf,
        tds: backendRow.tds,
        deduction: backendRow.deduction,
        totalDeduction: backendRow.totalDeduction,
        net: backendRow.netSalaryPayable,
      };
    }

    const s = salaryStructures.find(
      (str) => str.employeeId === emp.id || str.employeeId === emp.employeeCode,
    );
    const monthlyCtc = s?.monthlyCtc ?? emp.monthlyCtc ?? 0;
    const comp = calculateSalaryComponents(monthlyCtc);
    const hasComponents = Boolean(
      s && (s.basic > 0 || s.hra > 0 || s.specialAllowance > 0),
    );
    const basic = hasComponents ? s!.basic : comp.basic;
    const hra = hasComponents ? s!.hra : comp.hra;
    const specialAllowance = hasComponents
      ? s!.specialAllowance
      : comp.specialAllowance;
    const gross = hasComponents ? basic + hra + specialAllowance : comp.grossEarnings;
    const ctc = s?.annualCtc || emp.annualCtc || monthlyCtc * 12;

    const empAttendance = (attendanceRecords ?? []).filter(
      (a) =>
        (a.employeeId === emp.id || a.employeeId === emp.employeeCode) &&
        a.date.startsWith(selectedMonth),
    );
    const presentDays = empAttendance.reduce((sum, a) => {
      if (a.status === "ABSENT") return sum;
      if (a.status === "HALF_DAY") return sum + 0.5;
      return sum + 1;
    }, 0);

    const payableAsPerAttendance =
      monthDays > 0 ? Math.round((gross / monthDays) * presentDays) : gross;
    const incentive =
      emp.performanceBonusFrequency === "MONTHLY"
        ? emp.performanceBonusAmount ?? 0
        : 0;
    const grossSalary = payableAsPerAttendance + incentive;

    const pt = s?.professionalTax ?? comp.professionalTax;
    const esic = (s as any)?.esicEmployee ?? (comp as any).esicEmployee ?? 0;
    const pf = s?.pfEmployee ?? comp.pfEmployee;
    const tds = s?.tdsMonthly ?? comp.tdsMonthly;
    const deduction = 0;
    const totalDeduction = pt + esic + pf + tds + deduction;
    const net = Math.max(0, grossSalary - totalDeduction);

    return {
      ctc,
      gross,
      monthDays,
      presentDays,
      payableAsPerAttendance,
      basic,
      hra,
      specialAllowance,
      incentive,
      grossSalary,
      pt,
      esic,
      pf,
      tds,
      deduction,
      totalDeduction,
      net,
    };
  };

  // Compute live calculations (matches table row adjGross / adjTotalDeduction / adjNet)
  const selectedEmployees = employees.filter((e) =>
    selectedEmpIds.includes(e.id),
  );
  const { totalGross, totalNet } = selectedEmployees.reduce(
    (acc, e) => {
      const c = getEmployeePayrollComponents(e);
      const incVal = customIncentives[e.id] ?? c.incentive;
      const tdsVal = customTds[e.id] ?? c.tds;
      const adjGross = c.payableAsPerAttendance + incVal;
      const adjTotalDeduction = c.pt + c.esic + c.pf + tdsVal + c.deduction;
      acc.totalGross += adjGross;
      acc.totalNet += Math.max(0, adjGross - adjTotalDeduction);
      return acc;
    },
    { totalGross: 0, totalNet: 0 },
  );

  const toggleSelectAll = () => {
    if (selectedEmpIds.length === employees.length) {
      setSelectedEmpIds([]);
    } else {
      setSelectedEmpIds(employees.map((e) => e.id));
    }
  };

  const toggleEmployee = (id: string) => {
    if (selectedEmpIds.includes(id)) {
      setSelectedEmpIds(selectedEmpIds.filter((empId) => empId !== id));
    } else {
      setSelectedEmpIds([...selectedEmpIds, id]);
    }
  };

  const handleRunPayroll = () => {
    if (selectedEmpIds.length === 0) {
      toast.warning("Please select at least one employee for the payroll run.");
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      const overrides: Record<string, { incentive?: number; tds?: number }> =
        {};
      for (const id of selectedEmpIds) {
        if (customIncentives[id] !== undefined || customTds[id] !== undefined) {
          overrides[id] = {
            ...(customIncentives[id] !== undefined
              ? { incentive: customIncentives[id] }
              : {}),
            ...(customTds[id] !== undefined ? { tds: customTds[id] } : {}),
          };
        }
      }
      processPayrollRun(selectedMonth, selectedEmpIds, overrides);
      setIsProcessing(false);
      setIsCompleted(true);
    }, 800);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            Execute Monthly Payroll Run
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            Process salaries, calculate statutory EPF, ESIC, and Professional
            Tax, and generate locked salary registers.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigate("/payroll/attendance-correction")}
          leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
          className="shrink-0"
        >
          Back to Attendance Correction
        </Button>
      </div>

      {isCompleted ? (
        <Card className="text-center p-8 sm:p-12 space-y-4 max-w-2xl mx-auto border-emerald-200 bg-emerald-50/20 shadow-md">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="text-2xl font-bold text-gray-950">
            Payroll Successfully Finalized!
          </h2>
          <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto leading-relaxed">
            {selectedMonth} payroll has been locked for {selectedEmpIds.length}{" "}
            employees with total net disbursement of{" "}
            <strong className="text-gray-950">{formatINR(totalNet)}</strong>.
            Individual payslips and NEFT disbursement registers are ready.
          </p>

          <div className="pt-4 flex items-center justify-center gap-3">
            <Button
              onClick={() => navigate("/payroll/payslips")}
              variant="primary"
              size="md"
            >
              View Generated Payslips
            </Button>
            <Button
              onClick={() => navigate("/payroll/dashboard")}
              variant="outline"
              size="md"
            >
              Return to Control Center
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Step 1 & 2: Month Selector & Summary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-gray-200/80 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-center">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Processing Month
              </span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="mt-1 text-base font-bold text-gray-950 bg-transparent border-none focus:outline-none cursor-pointer"
              >
                {Array.from({ length: 6 }, (_, i) => {
                  const d = new Date();
                  d.setDate(1);
                  d.setMonth(d.getMonth() - i);
                  const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
                  const label = d.toLocaleDateString("en-IN", {
                    month: "long",
                    year: "numeric",
                  });
                  return (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="p-4 rounded-xl border border-gray-200/80 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-center">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Selected Staff
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-gray-950">
                  {selectedEmpIds.length}
                </span>
                <span className="text-xs text-gray-500">
                  of {employees.length} employees
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-gray-200/80 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-center">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Gross Disbursement
              </span>
              <p className="text-2xl font-bold text-gray-950 mt-1 font-mono">
                {formatCompactINR(totalGross)}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#111312] text-white flex flex-col justify-center shadow-sm">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#80B6A1]">
                Net Take-Home Payable
              </span>
              <p className="text-2xl font-bold text-white mt-1 font-mono">
                {formatCompactINR(totalNet)}
              </p>
            </div>
          </div>

          {/* Employee Selection List */}
          <div className="bg-white rounded-xl border border-gray-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
            {!isAttendanceConfirmed ? (
              <div className="p-10 text-center space-y-3">
                <h3 className="text-base font-semibold text-gray-950">
                  Attendance Not Confirmed Yet
                </h3>
                <p className="text-xs text-gray-500 max-w-md mx-auto">
                  Please review and confirm day-wise attendance in Attendance
                  Correction before executing the payroll run for{" "}
                  {selectedMonth}.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/payroll/attendance-correction")}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gray-950 hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
                >
                  Go to Attendance Correction &rarr;
                </button>
              </div>
            ) : (
              <>
                <div className="p-4 sm:p-5 border-b border-gray-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="selectAllEmps"
                      checked={selectedEmpIds.length === employees.length}
                      onChange={toggleSelectAll}
                      className="rounded border-gray-300 text-gray-950 focus:ring-gray-950/20 w-4 h-4 cursor-pointer accent-gray-950"
                    />
                    <div>
                      <label
                        htmlFor="selectAllEmps"
                        className="text-sm font-bold text-gray-950 cursor-pointer block"
                      >
                        Included Employees in Payroll Batch (
                        {selectedEmpIds.length}/{employees.length})
                      </label>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Verify individual salary components and payable
                        deductions before executing batch lock.
                      </p>
                    </div>
                  </div>

                  <Button
                    onClick={handleRunPayroll}
                    variant="primary"
                    size="md"
                    isLoading={isProcessing}
                    disabled={
                      selectedEmpIds.length > 0 &&
                      selectedEmpIds.every((id) =>
                        payroll.some(
                          (p) =>
                            p.month === selectedMonth && p.employeeId === id,
                        ),
                      )
                    }
                    leftIcon={<CheckCircle2 className="w-4 h-4" />}
                  >
                    {selectedEmpIds.length > 0 &&
                    selectedEmpIds.every((id) =>
                      payroll.some(
                        (p) => p.month === selectedMonth && p.employeeId === id,
                      ),
                    )
                      ? "Already Processed & Locked"
                      : `Process & Lock Payroll (${selectedEmpIds.length})`}
                  </Button>
                </div>

                <div className="overflow-x-auto max-h-[520px]">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead className="sticky top-0 bg-gray-50/90 backdrop-blur-xs border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500 font-semibold z-10 whitespace-nowrap">
                      <tr>
                        <th className="py-3 px-3 w-10"></th>
                        <th className="py-3 px-3">Employee Code</th>
                        <th className="py-3 px-3">Name</th>
                        <th className="py-3 px-3">Gender</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3">CTC</th>
                        <th className="py-3 px-3">Gross</th>
                        <th className="py-3 px-3">Month days</th>
                        <th className="py-3 px-3">Present days</th>
                        <th className="py-3 px-3">Payable as per attendance</th>
                        <th className="py-3 px-3">Basic</th>
                        <th className="py-3 px-3">HRA</th>
                        <th className="py-3 px-3">Special allowance</th>
                        <th className="py-3 px-3">Incentive</th>
                        <th className="py-3 px-3">Gross salary</th>
                        <th className="py-3 px-3 text-rose-700">
                          Profession Tax (PT)
                        </th>
                        <th className="py-3 px-3 text-rose-700">
                          Employee&apos;s State Insurance Corporation (ESIC)
                        </th>
                        <th className="py-3 px-3 text-rose-700">
                          Provident Fund (PF)
                        </th>
                        <th className="py-3 px-3 text-rose-700">TDS</th>
                        <th className="py-3 px-3 text-rose-700">Deduction</th>
                        <th className="py-3 px-3 text-rose-700">
                          Total deduction
                        </th>
                        <th className="py-3 px-3 text-right font-bold text-gray-950">
                          Net Salary Payable
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 whitespace-nowrap">
                      {employees
                        .filter((emp) => {
                          const saved = sessionStorage.getItem(
                            `payroll_selected_emps_${selectedMonth}`,
                          );
                          if (!saved) return true;
                          try {
                            const parsed = JSON.parse(saved);
                            return Array.isArray(parsed)
                              ? parsed.includes(emp.id)
                              : true;
                          } catch {
                            return true;
                          }
                        })
                        .map((emp) => {
                          const isSelected = selectedEmpIds.includes(emp.id);
                          const c = getEmployeePayrollComponents(emp);
                          const incVal =
                            customIncentives[emp.id] ?? c.incentive;
                          const tdsVal = customTds[emp.id] ?? c.tds;
                          const adjGross = c.payableAsPerAttendance + incVal;
                          const adjTotalDeduction =
                            c.pt + c.esic + c.pf + tdsVal + c.deduction;
                          const adjNet = Math.max(
                            0,
                            adjGross - adjTotalDeduction,
                          );

                          return (
                            <tr
                              key={emp.id}
                              className={`hover:bg-gray-50/70 transition-colors text-xs ${
                                isSelected ? "" : "opacity-40"
                              }`}
                            >
                              <td className="py-3 px-3">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleEmployee(emp.id)}
                                  className="rounded border-gray-300 text-gray-950 focus:ring-gray-950/20 w-4 h-4 cursor-pointer accent-gray-950"
                                />
                              </td>
                              <td className="py-3 px-3 font-mono text-gray-600">
                                {emp.employeeCode}
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-2">
                                  <Avatar
                                    src={emp.avatar}
                                    name={`${emp.firstName} ${emp.lastName}`}
                                    size="xs"
                                  />
                                  <span className="font-semibold text-gray-950 inline-flex items-center gap-1.5">
                                    {emp.firstName} {emp.lastName}
                                    {payroll.some(
                                      (p) =>
                                        p.month === selectedMonth &&
                                        p.employeeId === emp.id,
                                    ) ? (
                                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                        PAID
                                      </span>
                                    ) : (
                                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                                        PENDING
                                      </span>
                                    )}
                                    {!isSelected && (
                                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                        HOLD
                                      </span>
                                    )}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-gray-600">
                                {emp.gender}
                              </td>
                              <td className="py-3 px-3">
                                <Badge
                                  variant={
                                    emp.status === "ACTIVE"
                                      ? "success"
                                      : "warning"
                                  }
                                >
                                  {emp.status}
                                </Badge>
                              </td>
                              <td className="py-3 px-3 font-mono text-gray-950">
                                {formatINR(c.ctc)}
                              </td>
                              <td className="py-3 px-3 font-mono font-semibold text-gray-950">
                                {formatINR(c.gross)}
                              </td>
                              <td className="py-3 px-3 font-mono text-gray-700">
                                {c.monthDays}
                              </td>
                              <td className="py-3 px-3 font-mono text-gray-700">
                                {c.presentDays}
                              </td>
                              <td className="py-3 px-3 font-mono text-gray-950">
                                {formatINR(c.payableAsPerAttendance)}
                              </td>
                              <td className="py-3 px-3 font-mono text-gray-700">
                                {formatINR(c.basic)}
                              </td>
                              <td className="py-3 px-3 font-mono text-gray-700">
                                {formatINR(c.hra)}
                              </td>
                              <td className="py-3 px-3 font-mono text-gray-700">
                                {formatINR(c.specialAllowance)}
                              </td>
                              <td className="py-3 px-3 font-mono text-emerald-700">
                                <input
                                  type="number"
                                  min={0}
                                  value={incVal}
                                  onChange={(e) =>
                                    setCustomIncentives((prev) => ({
                                      ...prev,
                                      [emp.id]: Math.max(
                                        0,
                                        Number(e.target.value) || 0,
                                      ),
                                    }))
                                  }
                                  className="w-24 px-2 py-1 text-xs font-mono text-emerald-700 bg-emerald-50/50 border border-emerald-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                  title="Bonus / Incentive / Overtime"
                                />
                              </td>
                              <td className="py-3 px-3 font-mono font-semibold text-gray-950">
                                {formatINR(adjGross)}
                              </td>
                              <td className="py-3 px-3 text-rose-600 font-mono">
                                -{formatINR(c.pt)}
                              </td>
                              <td className="py-3 px-3 text-rose-600 font-mono">
                                -{formatINR(c.esic)}
                              </td>
                              <td className="py-3 px-3 text-rose-600 font-mono">
                                -{formatINR(c.pf)}
                              </td>
                              <td className="py-3 px-3">
                                <input
                                  type="number"
                                  min={0}
                                  value={tdsVal}
                                  onChange={(e) =>
                                    setCustomTds((prev) => ({
                                      ...prev,
                                      [emp.id]: Number(e.target.value) || 0,
                                    }))
                                  }
                                  className="w-24 rounded-lg border border-rose-200 px-2 py-1 text-xs font-mono text-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-300"
                                  title="Custom TDS Override"
                                />
                              </td>
                              <td className="py-3 px-3 text-rose-600 font-mono">
                                -{formatINR(c.deduction)}
                              </td>
                              <td className="py-3 px-3 text-rose-700 font-mono font-semibold">
                                -{formatINR(adjTotalDeduction)}
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-gray-950 font-mono text-xs">
                                {formatINR(adjNet)}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {isAttendanceConfirmed &&
            (() => {
              const saved = sessionStorage.getItem(
                `payroll_selected_emps_${selectedMonth}`,
              );
              if (!saved) return null;
              let parsed: string[] = [];
              try {
                parsed = JSON.parse(saved);
              } catch {
                return null;
              }
              const heldEmployees = employees.filter(
                (e) =>
                  !parsed.includes(e.id) &&
                  !payroll.some(
                    (p) => p.month === selectedMonth && p.employeeId === e.id,
                  ),
              );
              if (heldEmployees.length === 0) return null;
              return (
                <div className="bg-amber-50/40 rounded-xl border border-amber-200/80 overflow-hidden mt-4">
                  <div className="p-4 border-b border-amber-200/60 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-amber-950">
                        Employees on Hold ({heldEmployees.length})
                      </h3>
                      <p className="text-xs text-amber-700">
                        These employees were marked HOLD in Attendance
                        Correction and are excluded from this payroll run.
                      </p>
                    </div>
                  </div>
                  <div className="divide-y divide-amber-100">
                    {heldEmployees.map((emp) => {
                      const c = getEmployeePayrollComponents(emp);
                      return (
                        <div
                          key={emp.id}
                          className="px-4 py-2.5 flex items-center justify-between text-xs bg-white/70"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-gray-500">
                              {emp.employeeCode}
                            </span>
                            <span className="font-semibold text-gray-900">
                              {emp.firstName} {emp.lastName}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                              HOLD
                            </span>
                          </div>
                          <div className="text-gray-600 font-mono">
                            Present: {c.presentDays} / {c.monthDays} &bull; Est.
                            Net: {formatINR(c.net)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
        </div>
      )}
    </div>
  );
}
