import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Coins, Search, ShieldCheck, Info, FileSpreadsheet, RotateCcw, Eye, X } from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { filterVisibleEmployees } from "../../lib/employeeStatus";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { formatINR, calculateSalaryComponents } from "../../lib/utils";

export function SalaryStructurePage() {
  const { employees: allEmployees, salaryStructures, departments } = useHrms();
  const employees = filterVisibleEmployees(allEmployees);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDept, setSelectedDept] = useState("ALL");

  const [sortBy, setSortBy] = useState<"name" | "ctc">("ctc");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [selectedDeduction, setSelectedDeduction] = useState<{
    name: string;
    code: string;
    employerPf: number;
    employerEsic: number;
    pf: number;
    esic: number;
    pt: number;
    tds: number;
    otherDed: number;
    total: number;
  } | null>(null);

  const filtered = employees
    .filter((e) => {
      const matchesDept = selectedDept === "ALL" || e.departmentId === selectedDept;
      const name = `${e.firstName} ${e.lastName}`.toLowerCase();
      const matchesSearch =
        name.includes(searchQuery.toLowerCase()) ||
        e.employeeCode.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesDept && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === "name") {
        const na = `${a.firstName} ${a.lastName}`.toLowerCase();
        const nb = `${b.firstName} ${b.lastName}`.toLowerCase();
        return sortDir === "asc" ? na.localeCompare(nb) : nb.localeCompare(na);
      }
      const sa = salaryStructures.find((item) => item.employeeId === a.id);
      const sb = salaryStructures.find((item) => item.employeeId === b.id);
      const ca = sa?.monthlyCtc ?? a.monthlyCtc ?? 0;
      const cb = sb?.monthlyCtc ?? b.monthlyCtc ?? 0;
      return sortDir === "asc" ? ca - cb : cb - ca;
    });

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            Salary Structures & Statutory Slabs
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            Component decomposition: Basic 50%, HRA 30%, Special Allowance 20%, EPF 12% (revised ₹25,000 statutory ceiling), and State PT.
          </p>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-3xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] flex items-center gap-3 flex-wrap justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[#697586] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search employee by name or ID..."
            className="w-full h-9 pl-9 pr-4 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-full text-[#111312] placeholder-[#697586] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="h-9 px-3.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-full text-[#111312] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          {(selectedDept !== "ALL" || searchQuery) && (
            <button
              onClick={() => {
                setSelectedDept("ALL");
                setSearchQuery("");
              }}
              className="h-9 px-3 text-xs text-[#4B5D6B] hover:text-[#111312] hover:bg-[#F7F9FB] rounded-full flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Salary Structures Table */}
      <div className="bg-white rounded-3xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#F7F9FB] border-b border-[#EDF1F6] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                <th className="py-3 px-3 w-12">S.No.</th>
                <th
                  onClick={() => {
                    if (sortBy === "name") setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                    else {
                      setSortBy("name");
                      setSortDir("asc");
                    }
                  }}
                  className="py-3 px-4 cursor-pointer select-none hover:text-gray-950"
                >
                  Employee {sortBy === "name" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                </th>
                <th
                  onClick={() => {
                    if (sortBy === "ctc") setSortDir((d) => (d === "asc" ? "desc" : "asc"));
                    else {
                      setSortBy("ctc");
                      setSortDir("desc");
                    }
                  }}
                  className="py-3 px-4 cursor-pointer select-none hover:text-gray-950"
                >
                  Monthly CTC {sortBy === "ctc" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                </th>
                <th className="py-3 px-4">Basic (50%)</th>
                <th className="py-3 px-4">HRA (30%)</th>
                <th className="py-3 px-4">Special Allowance</th>
                <th className="py-3 px-4 text-rose-700">Deductions</th>
                <th className="py-3 px-4 text-right font-bold text-gray-950">In-Hand Salary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-gray-400 text-xs">
                    No employees found matching selected parameters.
                  </td>
                </tr>
              ) : (
                filtered.map((emp, idx) => {
                  const s = salaryStructures.find((item) => item.employeeId === emp.id);
                  const ctc = s?.monthlyCtc ?? emp.monthlyCtc;
                  const fallback = calculateSalaryComponents(ctc);
                  const hasComponents = Boolean(
                    s && (s.basic > 0 || s.hra > 0 || s.specialAllowance > 0)
                  );
                  const basic = hasComponents ? s!.basic : fallback.basic;
                  const hra = hasComponents ? s!.hra : fallback.hra;
                  const special = hasComponents ? s!.specialAllowance : fallback.specialAllowance;
                  const gross = basic + hra + special;
                  const pfWages = basic + special;
                  const pf = s?.pfEmployee ?? (pfWages > 25000 ? 3000 : Math.round(pfWages * 0.12));
                  const esicApplicable = gross / 2 <= 21000;
                  const esic = s?.esicEmployee ?? (esicApplicable ? Math.round(basic * 0.0075) : 0);
                  const employerEsic =
                    (s as any)?.esicEmployer ?? (esicApplicable ? Math.round(basic * 0.0325) : 0);
                  const employerPf =
                    (s as any)?.pfEmployer ?? (pfWages > 25000 ? 3250 : Math.round(pfWages * 0.13));
                  const tds = s?.tdsMonthly ?? 0;
                  const otherDed = s?.otherDeductions ?? 0;
                  const pt = s?.professionalTax ?? (gross > 25000 ? 200 : 0);
                  const totalDeduction = pf + pt + esic + tds + otherDed;
                  const totalCtcToNetDeduction = totalDeduction + employerPf + employerEsic;
                  const inHand = Math.max(0, ctc - totalCtcToNetDeduction);

                  return (
                    <tr key={emp.id} className="hover:bg-gray-50/70 transition-colors text-xs">
                      <td className="py-3.5 px-3 text-gray-500 font-mono">{idx + 1}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            src={emp.avatar}
                            name={`${emp.firstName} ${emp.lastName}`}
                            size="xs"
                          />
                          <div>
                            <p className="font-semibold text-gray-950 text-xs">
                              {emp.firstName} {emp.lastName}
                            </p>
                            <span className="text-[11px] font-mono text-gray-500">{emp.employeeCode}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-bold text-gray-950 font-mono">
                        {formatINR(ctc)}
                      </td>

                      <td className="py-3.5 px-4 font-medium text-gray-800 font-mono">{formatINR(basic)}</td>
                      <td className="py-3.5 px-4 text-gray-600 font-mono">{formatINR(hra)}</td>
                      <td className="py-3.5 px-4 text-gray-600 font-mono">{formatINR(special)}</td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-rose-600 font-semibold font-mono">
                            {totalCtcToNetDeduction > 0 ? `-${formatINR(totalCtcToNetDeduction)}` : formatINR(0)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedDeduction({
                                name: `${emp.firstName} ${emp.lastName}`,
                                code: emp.employeeCode,
                                employerPf,
                                employerEsic,
                                pf,
                                esic,
                                pt,
                                tds,
                                otherDed,
                                total: totalDeduction,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-gray-200 bg-gray-50 hover:bg-gray-100 text-[11px] font-medium text-gray-700"
                            title="View Deduction Breakdown"
                          >
                            <Eye className="w-3 h-3" />
                            View
                          </button>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-bold text-gray-950 text-xs font-mono">
                        {formatINR(inHand)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedDeduction &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-950">Deduction Breakdown</h3>
                <p className="text-xs text-gray-500">
                  {selectedDeduction.name} ({selectedDeduction.code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDeduction(null)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Employer PF</span>
                <span className="font-mono font-semibold text-rose-600">-{formatINR(selectedDeduction.employerPf)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Employee PF</span>
                <span className="font-mono font-semibold text-rose-600">-{formatINR(selectedDeduction.pf)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Employer ESIC</span>
                <span className="font-mono font-semibold text-rose-600">-{formatINR(selectedDeduction.employerEsic)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Employee ESIC</span>
                <span className="font-mono font-semibold text-rose-600">-{formatINR(selectedDeduction.esic)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Profession Tax (PT)</span>
                <span className="font-mono font-semibold text-rose-600">-{formatINR(selectedDeduction.pt)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">TDS</span>
                <span className="font-mono font-semibold text-rose-600">-{formatINR(selectedDeduction.tds)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-600">Other Deduction</span>
                <span className="font-mono font-semibold text-rose-600">-{formatINR(selectedDeduction.otherDed)}</span>
              </div>
              <div className="flex justify-between pt-2 font-bold text-gray-950">
                <span>Total Employee Deduction</span>
                <span className="font-mono text-rose-700">-{formatINR(selectedDeduction.total)}</span>
              </div>
              <div className="flex justify-between py-1 font-semibold text-gray-800">
                <span>Total Employer Contribution</span>
                <span className="font-mono text-rose-600">-{formatINR(selectedDeduction.employerPf + selectedDeduction.employerEsic)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-gray-200 font-bold text-gray-950">
                <span>Total Deduction (CTC to Net)</span>
                <span className="font-mono text-rose-700">-{formatINR(selectedDeduction.total + selectedDeduction.employerPf + selectedDeduction.employerEsic)}</span>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
