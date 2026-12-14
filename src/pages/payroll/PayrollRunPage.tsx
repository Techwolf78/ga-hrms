import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../lib/apiClient";
import {
  Receipt,
  CheckCircle2,
  Calendar,
  Users,
  Coins,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader, CardTitle, CardContent } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { formatINR, formatCompactINR, calculateSalaryComponents } from "../../lib/utils";

export function PayrollRunPage() {
  const { employees, salaryStructures, attendanceRecords, processPayrollRun } = useHrms();
  const navigate = useNavigate();

  const [selectedMonth, setSelectedMonth] = useState("2026-11");
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>(employees.map((e) => e.id));
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [previewRows, setPreviewRows] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ rows: Array<Record<string, any>> }>(`/payroll/preview?month=${selectedMonth}`)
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
  const monthDays = new Date(Number(yearStr), Number(monthStr), 0).getDate() || 30;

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
      (str) => str.employeeId === emp.id || str.employeeId === emp.employeeCode
    );
    const gross = s?.grossSalary ?? emp.monthlyCtc ?? 0;
    const ctc = emp.annualCtc ?? gross * 12;
    const comp = calculateSalaryComponents(gross);

    const empAttendance = attendanceRecords.filter(
      (a) => a.employeeId === emp.id && a.date.startsWith(selectedMonth)
    );
    const presentDays =
      empAttendance.length > 0
        ? empAttendance.filter((a) => a.status === "PRESENT" || a.status === "HALF_DAY").length
        : monthDays;

    const payableAsPerAttendance =
      monthDays > 0 ? Math.round((gross / monthDays) * presentDays) : gross;
    const basic = s?.basic ?? comp.basic;
    const hra = s?.hra ?? comp.hra;
    const specialAllowance = s?.specialAllowance ?? comp.specialAllowance;
    const incentive = emp.performanceBonusAmount ?? 0;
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

  // Compute live calculations
  const selectedEmployees = employees.filter((e) => selectedEmpIds.includes(e.id));
  const totalGross = selectedEmployees.reduce((sum, e) => sum + e.monthlyCtc, 0);
  const totalDeductions = selectedEmployees.reduce((sum, e) => {
    const c = getEmployeePayrollComponents(e);
    return sum + c.pf + c.pt + c.tds;
  }, 0);
  const totalNet = totalGross - totalDeductions;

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
      alert("Please select at least one employee for the payroll run.");
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      processPayrollRun(selectedMonth, selectedEmpIds);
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
            Process salaries, calculate statutory EPF, ESIC, and Professional Tax, and generate locked salary registers.
          </p>
        </div>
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
            October 2026 payroll has been locked for {selectedEmpIds.length} employees with total net
            disbursement of <strong className="text-gray-950">{formatINR(totalNet)}</strong>. Individual payslips and NEFT disbursement registers are ready.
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
                <option value="2026-11">November 2026</option>
                <option value="2026-10">October 2026</option>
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
                <span className="text-xs text-gray-500">of {employees.length} employees</span>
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
                  <label htmlFor="selectAllEmps" className="text-sm font-bold text-gray-950 cursor-pointer block">
                    Included Employees in Payroll Batch ({selectedEmpIds.length}/{employees.length})
                  </label>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Verify individual salary components and payable deductions before executing batch lock.
                  </p>
                </div>
              </div>

              <Button
                onClick={handleRunPayroll}
                variant="primary"
                size="md"
                isLoading={isProcessing}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                Process & Lock Payroll ({selectedEmpIds.length})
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
                    <th className="py-3 px-3 text-rose-700">Profession Tax (PT)</th>
                    <th className="py-3 px-3 text-rose-700">Employee&apos;s State Insurance Corporation (ESIC)</th>
                    <th className="py-3 px-3 text-rose-700">Provident Fund (PF)</th>
                    <th className="py-3 px-3 text-rose-700">TDS</th>
                    <th className="py-3 px-3 text-rose-700">Deduction</th>
                    <th className="py-3 px-3 text-rose-700">Total deduction</th>
                    <th className="py-3 px-3 text-right font-bold text-gray-950">Net Salary Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 whitespace-nowrap">
                  {employees.map((emp) => {
                    const isSelected = selectedEmpIds.includes(emp.id);
                    const c = getEmployeePayrollComponents(emp);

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
                        <td className="py-3 px-3 font-mono text-gray-600">{emp.employeeCode}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <Avatar
                              src={emp.avatar}
                              name={`${emp.firstName} ${emp.lastName}`}
                              size="xs"
                            />
                            <span className="font-semibold text-gray-950">
                              {emp.firstName} {emp.lastName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-gray-600">{emp.gender}</td>
                        <td className="py-3 px-3">
                          <Badge variant={emp.status === "ACTIVE" ? "success" : "warning"}>
                            {emp.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 font-mono text-gray-950">{formatINR(c.ctc)}</td>
                        <td className="py-3 px-3 font-mono font-semibold text-gray-950">{formatINR(c.gross)}</td>
                        <td className="py-3 px-3 font-mono text-gray-700">{c.monthDays}</td>
                        <td className="py-3 px-3 font-mono text-gray-700">{c.presentDays}</td>
                        <td className="py-3 px-3 font-mono text-gray-950">{formatINR(c.payableAsPerAttendance)}</td>
                        <td className="py-3 px-3 font-mono text-gray-700">{formatINR(c.basic)}</td>
                        <td className="py-3 px-3 font-mono text-gray-700">{formatINR(c.hra)}</td>
                        <td className="py-3 px-3 font-mono text-gray-700">{formatINR(c.specialAllowance)}</td>
                        <td className="py-3 px-3 font-mono text-emerald-700">{formatINR(c.incentive)}</td>
                        <td className="py-3 px-3 font-mono font-semibold text-gray-950">{formatINR(c.grossSalary)}</td>
                        <td className="py-3 px-3 text-rose-600 font-mono">-{formatINR(c.pt)}</td>
                        <td className="py-3 px-3 text-rose-600 font-mono">-{formatINR(c.esic)}</td>
                        <td className="py-3 px-3 text-rose-600 font-mono">-{formatINR(c.pf)}</td>
                        <td className="py-3 px-3 text-rose-600 font-mono">-{formatINR(c.tds)}</td>
                        <td className="py-3 px-3 text-rose-600 font-mono">-{formatINR(c.deduction)}</td>
                        <td className="py-3 px-3 text-rose-700 font-mono font-semibold">-{formatINR(c.totalDeduction)}</td>
                        <td className="py-3 px-3 text-right font-bold text-gray-950 font-mono text-xs">
                          {formatINR(c.net)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
