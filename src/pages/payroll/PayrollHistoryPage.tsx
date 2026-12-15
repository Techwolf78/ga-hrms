import { useMemo, useState } from "react";
import { History, CheckCircle2 } from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";

export function PayrollHistoryPage() {
  const { payrollRecords, employees } = useHrms() as any;
  const [selectedMonth, setSelectedMonth] = useState<string>("");

  const empMap = useMemo(() => {
    const m: Record<string, any> = {};
    for (const e of employees ?? []) {
      m[e.id] = e;
      if (e.employeeCode) m[e.employeeCode] = e;
    }
    return m;
  }, [employees]);

  const monthsSummary = useMemo(() => {
    const groups: Record<
      string,
      {
        month: string;
        monthName: string;
        count: number;
        totalGross: number;
        totalDeductions: number;
        totalNet: number;
        status: string;
        processedDate: string;
      }
    > = {};

    for (const r of payrollRecords ?? []) {
      if (!groups[r.month]) {
        groups[r.month] = {
          month: r.month,
          monthName: r.monthName || r.month,
          count: 0,
          totalGross: 0,
          totalDeductions: 0,
          totalNet: 0,
          status: r.status || "PROCESSED",
          processedDate: r.processedDate || "",
        };
      }
      groups[r.month].count += 1;
      groups[r.month].totalGross += Number(r.grossSalary ?? 0);
      groups[r.month].totalDeductions += Number(r.totalDeductions ?? 0);
      groups[r.month].totalNet += Number(r.netSalary ?? 0);
    }

    return Object.values(groups).sort((a, b) => b.month.localeCompare(a.month));
  }, [payrollRecords]);

  const activeMonth = selectedMonth || monthsSummary[0]?.month || "";

  const activeRows = useMemo(
    () => (payrollRecords ?? []).filter((r: any) => r.month === activeMonth),
    [payrollRecords, activeMonth]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gray-100 text-gray-800 border border-gray-200">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-950">Payroll History</h1>
            <p className="text-xs text-gray-500">
              View processed monthly payroll runs and employee-wise salary registers.
            </p>
          </div>
        </div>
      </div>

      {monthsSummary.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-gray-200/80 text-center text-sm text-gray-500">
          No payroll runs recorded yet. Process a payroll batch in Execute Pay Run to see history here.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {monthsSummary.map((m) => {
              const isActive = m.month === activeMonth;
              return (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setSelectedMonth(m.month)}
                  className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                    isActive
                      ? "bg-gray-950 text-white border-gray-950 shadow-sm"
                      : "bg-white text-gray-900 border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{m.monthName}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        isActive ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {m.status}
                    </span>
                  </div>
                  <div className={`text-xs mt-2 ${isActive ? "text-gray-300" : "text-gray-500"}`}>
                    {m.count} employees &bull; Net: &#8377;{Math.round(m.totalNet).toLocaleString("en-IN")}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50/90 border-b border-gray-200 text-[11px] font-semibold text-gray-600 uppercase tracking-wider">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-3">Month Days</th>
                    <th className="py-3 px-3">Present Days</th>
                    <th className="py-3 px-3">Gross Salary</th>
                    <th className="py-3 px-3 text-rose-700">Total Deductions</th>
                    <th className="py-3 px-4 text-right">Net Salary Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {activeRows.map((r: any) => {
                    const emp = empMap[r.employeeId];
                    return (
                      <tr key={r.id} className="hover:bg-gray-50/60">
                        <td className="py-3 px-4">
                          <div className="font-medium text-gray-900">
                            {emp ? `${emp.firstName} ${emp.lastName}` : r.employeeId}
                          </div>
                          <div className="text-[11px] text-gray-500">{emp?.employeeCode ?? r.employeeId}</div>
                        </td>
                        <td className="py-3 px-3">{r.workingDaysInMonth}</td>
                        <td className="py-3 px-3">{r.presentDays}</td>
                        <td className="py-3 px-3">&#8377;{Math.round(r.grossSalary ?? 0).toLocaleString("en-IN")}</td>
                        <td className="py-3 px-3 text-rose-700">
                          -&#8377;{Math.round(r.totalDeductions ?? 0).toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-gray-950">
                          &#8377;{Math.round(r.netSalary ?? 0).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
