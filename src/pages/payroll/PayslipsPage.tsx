import React, { useState, useMemo } from "react";
import { apiRequest } from "../../lib/apiClient";
import {
  FileSpreadsheet,
  Eye,
  Mail,
  Download,
  Printer,
  Search,
  RotateCcw,
  Receipt,
  CheckCircle2,
  Building2,
  Wallet,
  Landmark,
  ShieldCheck,
  FileCheck,
  FileText,
  Calendar,
  Users,
  Lock,
  ArrowUpRight,
  CreditCard,
  Percent,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { PayrollRecord } from "../../types/hrms";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { PayslipModal } from "./PayslipModal";
import { formatINR, exportToCsv, formatDate } from "../../lib/utils";

export function PayslipsPage() {
  const { payroll, employees, departments, designations, branches, salaryStructures } = useHrms();
  const { user } = useAuth();

  const role: string = user?.role || "EMPLOYEE";
  const isSuperAdmin = role === "SUPER_ADMIN";

  if (role === "EMPLOYEE" || role === "MANAGER") {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white rounded-3xl border border-[#DDE3EA] shadow-[0_4px_24px_rgba(3,45,66,0.05)] p-8 text-center space-y-4">
          <svg
            viewBox="0 0 360 220"
            className="w-full max-w-[300px] mx-auto"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Soft background blob */}
            <ellipse cx="180" cy="188" rx="120" ry="14" fill="#E9F5F3" />
            {/* Browser window */}
            <rect x="64" y="34" width="212" height="142" rx="14" fill="#F7F9FB" stroke="#CBD5E1" strokeWidth="2.5" />
            <path d="M64 48C64 40.268 70.268 34 78 34H262C269.732 34 276 40.268 276 48V62H64V48Z" fill="#E2E8F0" />
            <circle cx="84" cy="48" r="4" fill="#F87171" />
            <circle cx="98" cy="48" r="4" fill="#FBBF24" />
            <circle cx="112" cy="48" r="4" fill="#34D399" />
            {/* Payslip lines inside screen */}
            <rect x="86" y="80" width="90" height="10" rx="5" fill="#1F8476" opacity="0.25" />
            <rect x="86" y="100" width="126" height="8" rx="4" fill="#CBD5E1" />
            <rect x="86" y="116" width="102" height="8" rx="4" fill="#CBD5E1" />
            <rect x="86" y="138" width="76" height="16" rx="8" fill="#1F8476" />
            <rect x="98" y="144" width="52" height="4" rx="2" fill="#FFFFFF" opacity="0.85" />
            {/* Floating gear */}
            <g transform="translate(232 92)">
              <circle cx="24" cy="24" r="18" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2.5" />
              <circle cx="24" cy="24" r="7" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2.5" />
              <rect x="21" y="0" width="6" height="8" rx="2" fill="#F59E0B" />
              <rect x="21" y="40" width="6" height="8" rx="2" fill="#F59E0B" />
              <rect x="0" y="21" width="8" height="6" rx="2" fill="#F59E0B" />
              <rect x="40" y="21" width="8" height="6" rx="2" fill="#F59E0B" />
            </g>
            {/* Traffic cone */}
            <path d="M52 184L64 142H76L88 184H52Z" fill="#F97316" />
            <path d="M59 162H81L84 172H56L59 162Z" fill="#FFFFFF" />
            <rect x="44" y="182" width="52" height="8" rx="4" fill="#334155" />
            {/* Under-construction ribbon */}
            <rect x="190" y="148" width="106" height="28" rx="8" fill="#032D42" />
            <text
              x="243"
              y="166"
              textAnchor="middle"
              fill="#BEF264"
              fontSize="10.5"
              fontWeight="700"
              fontFamily="system-ui, -apple-system, sans-serif"
              letterSpacing="0.8"
            >
              COMING SOON
            </text>
          </svg>

          <h2 className="text-xl font-bold text-[#111312]">Payslips — Under Development</h2>
          <p className="text-xs text-[#697586] leading-relaxed max-w-sm mx-auto">
            We&apos;re putting the finishing touches on your monthly payslips and downloadable PDF
            statements. Check back soon!
          </p>
        </div>
      </div>
    );
  }

  if (role === "EMPLOYEE" || role === "MANAGER") {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white rounded-3xl border border-[#DDE3EA] shadow-[0_4px_24px_rgba(3,45,66,0.05)] p-8 text-center space-y-4">
          <svg
            viewBox="0 0 360 220"
            className="w-full max-w-[300px] mx-auto"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Soft background blob */}
            <ellipse cx="180" cy="188" rx="120" ry="14" fill="#E9F5F3" />
            {/* Browser window */}
            <rect x="64" y="34" width="212" height="142" rx="14" fill="#F7F9FB" stroke="#CBD5E1" strokeWidth="2.5" />
            <path d="M64 48C64 40.268 70.268 34 78 34H262C269.732 34 276 40.268 276 48V62H64V48Z" fill="#E2E8F0" />
            <circle cx="84" cy="48" r="4" fill="#F87171" />
            <circle cx="98" cy="48" r="4" fill="#FBBF24" />
            <circle cx="112" cy="48" r="4" fill="#34D399" />
            {/* Payslip lines inside screen */}
            <rect x="86" y="80" width="90" height="10" rx="5" fill="#1F8476" opacity="0.25" />
            <rect x="86" y="100" width="126" height="8" rx="4" fill="#CBD5E1" />
            <rect x="86" y="116" width="102" height="8" rx="4" fill="#CBD5E1" />
            <rect x="86" y="138" width="76" height="16" rx="8" fill="#1F8476" />
            <rect x="98" y="144" width="52" height="4" rx="2" fill="#FFFFFF" opacity="0.85" />
            {/* Floating gear */}
            <g transform="translate(232 92)">
              <circle cx="24" cy="24" r="18" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2.5" />
              <circle cx="24" cy="24" r="7" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2.5" />
              <rect x="21" y="0" width="6" height="8" rx="2" fill="#F59E0B" />
              <rect x="21" y="40" width="6" height="8" rx="2" fill="#F59E0B" />
              <rect x="0" y="21" width="8" height="6" rx="2" fill="#F59E0B" />
              <rect x="40" y="21" width="8" height="6" rx="2" fill="#F59E0B" />
            </g>
            {/* Traffic cone */}
            <path d="M52 184L64 142H76L88 184H52Z" fill="#F97316" />
            <path d="M59 162H81L84 172H56L59 162Z" fill="#FFFFFF" />
            <rect x="44" y="182" width="52" height="8" rx="4" fill="#334155" />
            {/* Under-construction ribbon */}
            <rect x="190" y="148" width="106" height="28" rx="8" fill="#032D42" />
            <text
              x="243"
              y="166"
              textAnchor="middle"
              fill="#BEF264"
              fontSize="10.5"
              fontWeight="700"
              fontFamily="system-ui, -apple-system, sans-serif"
              letterSpacing="0.8"
            >
              COMING SOON
            </text>
          </svg>

          <h2 className="text-xl font-bold text-[#111312]">Payslips — Under Development</h2>
          <p className="text-xs text-[#697586] leading-relaxed max-w-sm mx-auto">
            We&apos;re putting the finishing touches on your monthly payslips and downloadable PDF
            statements. Check back soon!
          </p>
        </div>
      </div>
    );
  }
  const isHrAdmin = role === "HR_ADMIN";
  const isManager = role === "MANAGER";
  const isEmployee = role === "EMPLOYEE";

  // Resolved current employee identity
  const currentEmployee = useMemo(() => {
    if (!user?.employeeId) return null;
    return (
      employees.find(
        (e) => e.id === user.employeeId || e.employeeCode === user.employeeId
      ) || null
    );
  }, [employees, user?.employeeId]);

  // Tab State: Manager & HR Admin can switch views
  const [activeTab, setActiveTab] = useState<"CORPORATE_REGISTER" | "MY_PAYSLIPS" | "TEAM_COMPENSATION">(() => {
    if (isSuperAdmin || isHrAdmin) return "CORPORATE_REGISTER";
    return "MY_PAYSLIPS";
  });

  // Modal State for viewing/printing a payslip
  const [viewingRecord, setViewingRecord] = useState<PayrollRecord | null>(null);

  // Corporate Filters
  const [selectedMonth, setSelectedMonth] = useState("ALL");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [selectedBranch, setSelectedBranch] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // TEMPORARY: UI-only GA62 payslip records (salary paid on ~10th of the following month).
  // Derived with fixed Monthly CTC = ₹40,000 (₹4.8 LPA) using the company 50/30/20 split,
  // 12% Emp / 13% Er PF on min(Basic + Special, ceiling), 0.75% Emp / 3.25% Er ESI on Gross,
  // and ₹200 PT, reflecting the EPFO ceiling revision (₹15,000 → ₹25,000) effective Sep 17, 2026
  // (Notification S.O. 5109(E)):
  //   - Jul/Aug 2026: Old ₹15,000 ceiling (Emp PF ₹1,800, Er PF ₹1,950 [₹1,800 + ₹150 EDLI/Admin])
  //   - Sep 2026: 16 days old rule (Sep 1–16) + 14 days new rule (Sep 17–30); +₹2 Special rounding to hit ₹33,443
  //   - Oct/Nov 2026: New ₹25,000 ceiling (PF wages ₹24,922, Emp PF ₹2,991, Er PF ₹3,240)
  // Remove this block once real payroll runs are persisted on the backend.
  const effectivePayroll = useMemo(() => {
    const ga62Emp = employees.find((e) => {
      const code = (e.employeeCode || "").replace(/[-\s]/g, "").toUpperCase();
      const id = (e.id || "").replace(/[-\s]/g, "").toUpperCase();
      return code === "GA62" || id === "GA62";
    });
    if (!ga62Emp) return payroll;

    const oldStructure = {
      basic: 18426,
      hra: 11056,
      special: 7370,
      grossSalary: 36852,
      pfDeduction: 1800,
      esicDeduction: 276,
      ptDeduction: 200,
      totalDeductions: 2276,
      netSalary: 34576,
    };
    const sepStructure = {
      basic: 18135,
      hra: 10881,
      special: 7255, // 16/30 old + 14/30 new gives 7,253 (Net ₹33,441); +₹2 rounding matches credited ₹33,443
      grossSalary: 36271,
      pfDeduction: 2356,
      esicDeduction: 272,
      ptDeduction: 200,
      totalDeductions: 2828,
      netSalary: 33443,
    };
    const newStructure = {
      basic: 17802,
      hra: 10681,
      special: 7120,
      grossSalary: 35603,
      pfDeduction: 2991,
      esicDeduction: 267,
      ptDeduction: 200,
      totalDeductions: 3458,
      netSalary: 32145,
    };

    const ga62Slips = [
      { month: "2026-11", monthName: "November 2026", workingDaysInMonth: 30, processedDate: "2026-12-10", ...newStructure },
      { month: "2026-10", monthName: "October 2026", workingDaysInMonth: 31, processedDate: "2026-11-06", ...newStructure },
      { month: "2026-09", monthName: "September 2026", workingDaysInMonth: 30, processedDate: "2026-10-10", ...sepStructure },
      { month: "2026-08", monthName: "August 2026", workingDaysInMonth: 31, processedDate: "2026-09-10", ...oldStructure },
      { month: "2026-07", monthName: "July 2026", workingDaysInMonth: 31, processedDate: "2026-08-10", ...oldStructure },
    ];

    const existingMonths = new Set(
      payroll.filter((p) => p.employeeId === ga62Emp.id).map((p) => p.month)
    );

    const tempRecords: PayrollRecord[] = ga62Slips
      .filter((entry) => !existingMonths.has(entry.month))
      .map((entry) => ({
        id: `temp-ga62-${entry.month}`,
        month: entry.month,
        monthName: entry.monthName,
        employeeId: ga62Emp.id,
        workingDaysInMonth: entry.workingDaysInMonth,
        presentDays: entry.workingDaysInMonth,
        paidLeaveDays: 0,
        lopDays: 0,
        grossSalary: entry.grossSalary,
        totalDeductions: entry.totalDeductions,
        netSalary: entry.netSalary,
        pfDeduction: entry.pfDeduction,
        esicDeduction: entry.esicDeduction,
        ptDeduction: entry.ptDeduction,
        tdsDeduction: 0,
        lopDeduction: 0,
        status: "PROCESSED",
        processedDate: entry.processedDate,
        paymentMode: "BANK_TRANSFER",
        earningsSnapshot: {
          basic: entry.basic,
          hra: entry.hra,
          special: entry.special,
        },
      } as PayrollRecord & { earningsSnapshot: { basic: number; hra: number; special: number } }));

    return [...tempRecords, ...payroll];
  }, [payroll, employees]);

  // =========================================================================
  // 1. DATA COMPUTATION - CORPORATE REGISTER (Super Admin / HR Admin)
  // =========================================================================
  const filteredCorporatePayroll = useMemo(() => {
    return effectivePayroll.filter((p) => {
      const emp = employees.find((e) => e.id === p.employeeId);
      if (!emp) return false;

      const matchesMonth = selectedMonth === "ALL" || p.month === selectedMonth;
      const matchesDept = selectedDept === "ALL" || emp.departmentId === selectedDept;
      const matchesBranch = selectedBranch === "ALL" || emp.branchId === selectedBranch;
      const matchesSearch =
        searchQuery === "" ||
        `${emp.firstName} ${emp.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.employeeCode.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesMonth && matchesDept && matchesBranch && matchesSearch;
    });
  }, [effectivePayroll, employees, selectedMonth, selectedDept, selectedBranch, searchQuery]);

  const totalGrossDisbursed = filteredCorporatePayroll.reduce((sum, p) => sum + p.grossSalary, 0);
  const totalDeductionsDisbursed = filteredCorporatePayroll.reduce((sum, p) => sum + p.totalDeductions, 0);
  const totalNetDisbursed = filteredCorporatePayroll.reduce((sum, p) => sum + p.netSalary, 0);

  // Export full bank NEFT disbursal register
  const handleExportCSV = () => {
    const headers = [
      "Pay Period",
      "Employee Code",
      "Employee Name",
      "Department",
      "Branch",
      "Bank Name",
      "Account Number",
      "IFSC Code",
      "Gross Salary (INR)",
      "Total Deductions (INR)",
      "Net Take-Home (INR)",
      "Payment Mode",
      "Disbursement Status",
    ];

    const rows = filteredCorporatePayroll.map((p) => {
      const emp = employees.find((e) => e.id === p.employeeId);
      const dept = departments.find((d) => d.id === emp?.departmentId);
      const branch = branches.find((b) => b.id === emp?.branchId);
      return [
        p.monthName,
        emp?.employeeCode || p.employeeId,
        `${emp?.firstName || ""} ${emp?.lastName || ""}`,
        dept?.name || "N/A",
        branch?.name || "N/A",
        emp?.bankName || "",
        p.id.startsWith("temp-ga62-") ? "50100803674341" : emp?.accountNumber || "",
        emp?.ifscCode || "",
        p.grossSalary,
        p.totalDeductions,
        p.netSalary,
        p.paymentMode,
        p.status,
      ];
    });

    exportToCsv("GA_HRMS_Corporate_Salary_Register", headers, rows);
  };

  const resetFilters = () => {
    setSelectedMonth("ALL");
    setSelectedDept("ALL");
    setSelectedBranch("ALL");
    setSearchQuery("");
  };

  // =========================================================================
  // 2. DATA COMPUTATION - MANAGER TEAM COMPENSATION
  // =========================================================================
  const directReports = useMemo(() => {
    if (!currentEmployee) return [];
    return employees.filter(
      (e) =>
        e.managerId === currentEmployee.id ||
        e.managerId === user?.employeeId ||
        (e.departmentId === currentEmployee.departmentId && e.id !== currentEmployee.id)
    );
  }, [employees, currentEmployee, user?.employeeId]);

  const teamPayroll = useMemo(() => {
    return payroll.filter((p) => {
      const isTeam = directReports.some((dr) => dr.id === p.employeeId);
      if (!isTeam) return false;
      const matchesMonth = selectedMonth === "ALL" || p.month === selectedMonth;
      const matchesSearch =
        searchQuery === "" ||
        employees.find((e) => e.id === p.employeeId)?.firstName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        employees.find((e) => e.id === p.employeeId)?.lastName.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesMonth && matchesSearch;
    });
  }, [payroll, directReports, selectedMonth, searchQuery, employees]);

  const totalTeamGross = teamPayroll.reduce((sum, p) => sum + p.grossSalary, 0);

  // =========================================================================
  // 3. DATA COMPUTATION - EMPLOYEE / PERSONAL PAYSLIPS
  // =========================================================================
  const myPayrollRecords = useMemo(() => {
    const targetEmpId = currentEmployee?.id || user?.employeeId;
    if (!targetEmpId) return [];
    return payroll.filter((p) => p.employeeId === targetEmpId);
  }, [payroll, currentEmployee?.id, user?.employeeId]);

  const latestSlip = myPayrollRecords[0];
  const ytdGross = myPayrollRecords.reduce((sum, p) => sum + p.grossSalary, 0);
  const ytdDeductions = myPayrollRecords.reduce((sum, p) => sum + p.totalDeductions, 0);
  const ytdNet = myPayrollRecords.reduce((sum, p) => sum + p.netSalary, 0);

  return (
    <div className="space-y-4">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER                                                            */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            {isEmployee || activeTab === "MY_PAYSLIPS"
              ? "My Salary Slips & Tax Documents"
              : activeTab === "TEAM_COMPENSATION"
              ? "Team Compensation & Disbursals"
              : "Corporate Salary Register & Disbursal Console"}
          </h1>
          <p className="text-xs sm:text-sm text-[#4B5D6B] mt-1">
            {isEmployee || activeTab === "MY_PAYSLIPS"
              ? "Confidential monthly salary slips, statutory Form 16, and EPF/tax deductions."
              : activeTab === "TEAM_COMPENSATION"
              ? "Direct reports' monthly compensation releases, salary bands, and payslip delivery status."
              : "Pan-organization salary register, statutory deductions audit, and bank NEFT payment exports."}
          </p>
        </div>

        {/* Global Action Button */}
        <div className="flex items-center gap-2">
          {(isSuperAdmin || (isHrAdmin && activeTab === "CORPORATE_REGISTER")) && (
            <Button
              onClick={handleExportCSV}
              variant="primary"
              size="sm"
              leftIcon={<Download className="w-4 h-4 text-white" />}
              className="bg-[#111312] hover:bg-[#166C61] text-white rounded-xl shadow-xs"
            >
              Export Bank NEFT (CSV)
            </Button>
          )}

          {(isEmployee || activeTab === "MY_PAYSLIPS") && latestSlip && (
            <Button
              onClick={() => setViewingRecord(latestSlip)}
              variant="primary"
              size="sm"
              leftIcon={<Printer className="w-4 h-4 text-white" />}
              className="bg-[#111312] hover:bg-[#166C61] text-white rounded-xl shadow-xs"
            >
              Print Latest Slip
            </Button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. ROLE TABS (FOR MANAGER AND HR ADMIN)                                  */}
      {/* ========================================================================= */}
      {(isManager || isHrAdmin) && (
        <div className="border-b border-[#DDE3EA] flex gap-6 text-xs font-semibold">
          {isHrAdmin && (
            <button
              onClick={() => setActiveTab("CORPORATE_REGISTER")}
              className={`pb-3 transition-colors flex items-center gap-2 ${
                activeTab === "CORPORATE_REGISTER"
                  ? "text-[#111312] border-b-2 border-[#111312] font-bold"
                  : "text-[#697586] hover:text-[#1B2430]"
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Corporate Salary Register</span>
            </button>
          )}

          {isManager && (
            <button
              onClick={() => setActiveTab("MY_PAYSLIPS")}
              className={`pb-3 transition-colors flex items-center gap-2 ${
                activeTab === "MY_PAYSLIPS"
                  ? "text-[#111312] border-b-2 border-[#111312] font-bold"
                  : "text-[#697586] hover:text-[#1B2430]"
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>My Payslips</span>
            </button>
          )}

          {isManager && (
            <button
              onClick={() => setActiveTab("TEAM_COMPENSATION")}
              className={`pb-3 transition-colors flex items-center gap-2 ${
                activeTab === "TEAM_COMPENSATION"
                  ? "text-[#111312] border-b-2 border-[#111312] font-bold"
                  : "text-[#697586] hover:text-[#1B2430]"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Direct Reports Compensation ({directReports.length})</span>
            </button>
          )}

          {isHrAdmin && (
            <button
              onClick={() => setActiveTab("MY_PAYSLIPS")}
              className={`pb-3 transition-colors flex items-center gap-2 ${
                activeTab === "MY_PAYSLIPS"
                  ? "text-[#111312] border-b-2 border-[#111312] font-bold"
                  : "text-[#697586] hover:text-[#1B2430]"
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>My Personal Payslips</span>
            </button>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. VIEW: EMPLOYEE & "MY PAYSLIPS"                                        */}
      {/* ========================================================================= */}
      {(isEmployee || activeTab === "MY_PAYSLIPS") && (
        <div className="space-y-6">
          {/* A. Personal Telemetry KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Latest Take-Home */}
            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                  Latest Take-Home Pay
                </span>
                <span className="w-8 h-8 rounded-lg bg-[#E6F4EA] text-[#188038] flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl font-bold text-[#1B2430] mt-2 font-mono">
                {formatINR(latestSlip?.netSalary ?? 0)}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#188038]" />
                <span className="text-[11px] text-[#188038] font-medium">
                  {latestSlip ? `${latestSlip.monthName} • Disbursed` : "No statements yet"}
                </span>
              </div>
            </div>

            {/* Card 2: YTD Fiscal Earnings */}
            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                  YTD Gross Earnings
                </span>
                <span className="w-8 h-8 rounded-lg bg-[#E0F2F1] text-[#111312] flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl font-bold text-[#1B2430] mt-2 font-mono">
                {formatINR(ytdGross)}
              </p>
              <p className="text-[11px] text-[#697586] mt-2">
                FY 2026–27 Cumulative Disbursal
              </p>
            </div>

            {/* Card 3: Statutory Deductions YTD */}
            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                  Total Deductions YTD
                </span>
                <span className="w-8 h-8 rounded-lg bg-[#FCE8E6] text-[#C62828] flex items-center justify-center">
                  <Percent className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl font-bold text-[#1B2430] mt-2 font-mono">
                {formatINR(ytdDeductions)}
              </p>
              <p className="text-[11px] text-[#697586] mt-2">
                EPF, ESIC, PT & Monthly TDS
              </p>
            </div>

            {/* Card 4: Tax Regime & Compliance */}
            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                  Tax Compliance
                </span>
                <span className="w-8 h-8 rounded-lg bg-[#FEF7E0] text-[#1B2430] flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-[#E69F00]" />
                </span>
              </div>
              <p className="text-sm font-bold text-[#1B2430] mt-2 font-mono">
                PAN: {currentEmployee?.pan || "Not Provided"}
              </p>
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#697586]">
                <span>New Regime (Sec 115BAC)</span>
                <Badge variant="cyan" size="sm">Active</Badge>
              </div>
            </div>
          </div>

          {/* B. Personal Payslips History Table */}
          <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-xs overflow-hidden">
            <div className="p-4 border-b border-[#DDE3EA] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[#1B2430] text-sm">Monthly Payslip Archive</h3>
                <p className="text-xs text-[#697586] mt-0.5">
                  Official payslips with statutory tax breakdowns and transaction receipts.
                </p>
              </div>
              <Badge variant="neutral" size="sm">
                {myPayrollRecords.length} Statements
              </Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                    <th className="py-3 px-4">Pay Period</th>
                    <th className="py-3 px-4">Gross Earnings</th>
                    <th className="py-3 px-4 text-[#C62828]">Total Deductions</th>
                    <th className="py-3 px-4 font-bold text-[#1B2430]">Net Take-Home</th>
                    <th className="py-3 px-4">Disbursement Mode</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE3EA]">
                  {myPayrollRecords.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F7F9FB] transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-[#1B2430]">
                        <div className="flex items-center gap-2">
                          <Receipt className="w-4 h-4 text-[#111312]" />
                          <span>{p.monthName}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#1B2430] font-mono">
                        {formatINR(p.grossSalary)}
                      </td>
                      <td className="py-3.5 px-4 text-[#C62828] font-medium font-mono">
                        -{formatINR(p.totalDeductions)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#1B2430] text-sm font-mono">
                        {formatINR(p.netSalary)}
                      </td>
                      <td className="py-3.5 px-4 text-[#697586]">
                        <div className="flex items-center gap-1.5">
                          <Landmark className="w-3.5 h-3.5 text-[#4B5D6B]" />
                          <span>NEFT Bank Transfer</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant="success" size="sm" dot>
                          {p.status === "PROCESSED" ? "PAID" : p.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            onClick={async () => {
                              try {
                                await apiRequest(`/payroll/payslips/${p.id}/send-email`, {
                                  method: "POST",
                                });
                                alert("Payslip sent to employee email!");
                              } catch (err: any) {
                                alert(err?.message || "Failed to send payslip");
                              }
                            }}
                            variant="outline"
                            size="sm"
                            leftIcon={<Mail className="w-3.5 h-3.5 text-emerald-700" />}
                            className="h-7 text-xs px-2.5 border-[#DDE3EA] hover:bg-emerald-50 text-emerald-700"
                          >
                            Send Payslip
                          </Button>
                          <Button
                            onClick={() => setViewingRecord(p)}
                            variant="outline"
                            size="sm"
                            leftIcon={<Eye className="w-3.5 h-3.5 text-[#111312]" />}
                            className="h-7 text-xs px-2.5 border-[#DDE3EA] hover:bg-[#F7F9FB] text-[#1B2430]"
                          >
                            View Payslip
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* C. Tax Documents & Statutory Compliance Cards */}
          <div>
            <h3 className="text-sm font-bold text-[#1B2430] mb-3">Statutory Compliance & Tax Documents</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs flex flex-col justify-between">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-[#E0F2F1] text-[#111312] flex items-center justify-center mb-3">
                    <FileCheck className="w-4 h-4" />
                  </div>
                  <h4 className="font-bold text-xs text-[#1B2430]">Form 16 (Part A & B)</h4>
                  <p className="text-[11px] text-[#697586] mt-1">
                    Annual TDS certificate issued by the organization for the previous financial year.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Download className="w-3.5 h-3.5 text-[#697586]" />}
                  className="mt-4 w-full text-xs border-[#DDE3EA] hover:bg-[#F7F9FB]"
                  onClick={() => alert("Downloading Form 16 (Part A & B)...")}
                >
                  Download Form 16
                </Button>
              </div>

              <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs flex flex-col justify-between">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-[#E6F4EA] text-[#188038] flex items-center justify-center mb-3">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <h4 className="font-bold text-xs text-[#1B2430]">EPF Passbook Statement</h4>
                  <p className="text-[11px] text-[#697586] mt-1">
                    UAN: {currentEmployee?.uan || "Not Provided"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<ArrowUpRight className="w-3.5 h-3.5 text-[#697586]" />}
                  className="mt-4 w-full text-xs border-[#DDE3EA] hover:bg-[#F7F9FB]"
                  onClick={() => window.open("https://unifiedportal-mem.epfindia.gov.in/memberinterface/", "_blank")}
                >
                  Open EPFO Portal
                </Button>
              </div>

              <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs flex flex-col justify-between">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-[#FEF7E0] text-[#E69F00] flex items-center justify-center mb-3">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h4 className="font-bold text-xs text-[#1B2430]">IT Investment Proofs</h4>
                  <p className="text-[11px] text-[#697586] mt-1">
                    Section 80C, 80D, and HRA proof submission verified by HR.
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-[#188038] font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                  </span>
                  <Badge variant="success" size="sm">
                    Approved
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. VIEW: MANAGER TEAM COMPENSATION                                       */}
      {/* ========================================================================= */}
      {isManager && activeTab === "TEAM_COMPENSATION" && (
        <div className="space-y-6">
          {/* Team Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                Direct Reports Managed
              </span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#1B2430]">{directReports.length}</span>
                <span className="text-xs text-[#697586]">team members</span>
              </div>
              <p className="text-[11px] text-[#188038] mt-2 font-medium">
                100% Assigned to your engineering hierarchy
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                Monthly Team Payroll
              </span>
              <p className="text-2xl font-bold text-[#1B2430] mt-2 font-mono">
                {formatINR(totalTeamGross)}
              </p>
              <p className="text-[11px] text-[#697586] mt-2">
                Active headcount compensation for November 2026
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                Payslip Release Status
              </span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#188038]">
                  {teamPayroll.length} / {directReports.length}
                </span>
                <span className="text-xs text-[#697586]">disbursed</span>
              </div>
              <p className="text-[11px] text-[#188038] mt-2 font-medium">
                All team payslips released and accessible
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-[#DDE3EA] shadow-xs flex items-center gap-3 flex-wrap justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search direct report by name..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] placeholder-[#697586] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 px-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
              >
                <option value="ALL">All Pay Months</option>
                {Array.from(new Set(payroll.map((p) => p.month)))
                  .sort()
                  .reverse()
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>

              {(selectedMonth !== "ALL" || searchQuery) && (
                <button
                  onClick={resetFilters}
                  className="h-9 px-2.5 text-xs text-[#697586] hover:text-[#1B2430] hover:bg-[#F7F9FB] rounded-lg flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Direct Reports Table */}
          <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                    <th className="py-3 px-4">Direct Report</th>
                    <th className="py-3 px-4">Designation</th>
                    <th className="py-3 px-4">Pay Period</th>
                    <th className="py-3 px-4">Gross Compensation</th>
                    <th className="py-3 px-4 font-bold text-[#1B2430]">Net Disbursed</th>
                    <th className="py-3 px-4">Payslip Release</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE3EA]">
                  {teamPayroll.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#697586]">
                        No direct report payroll records found.
                      </td>
                    </tr>
                  ) : (
                    teamPayroll.map((p) => {
                      const emp = employees.find((e) => e.id === p.employeeId);
                      const desig = designations.find((d) => d.id === emp?.designationId);
                      return (
                        <tr key={p.id} className="hover:bg-[#F7F9FB] transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <Avatar
                                src={emp?.avatar}
                                name={`${emp?.firstName} ${emp?.lastName}`}
                                size="xs"
                              />
                              <div>
                                <span className="font-semibold text-[#1B2430] block text-xs">
                                  {emp?.firstName} {emp?.lastName}
                                </span>
                                <span className="text-[11px] text-[#697586] font-mono">
                                  {emp?.employeeCode}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-[#1B2430]">
                            {desig?.title || "Engineer"}
                          </td>

                          <td className="py-3.5 px-4 font-medium text-[#1B2430]">
                            {p.monthName}
                          </td>

                          <td className="py-3.5 px-4 font-medium text-[#1B2430] font-mono">
                            {formatINR(p.grossSalary)}
                          </td>

                          <td className="py-3.5 px-4 font-bold text-[#1B2430] font-mono">
                            {formatINR(p.netSalary)}
                          </td>

                          <td className="py-3.5 px-4">
                            <Badge variant="success" size="sm" dot>
                              Disbursed
                            </Badge>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <Button
                              onClick={() => setViewingRecord(p)}
                              variant="outline"
                              size="sm"
                              leftIcon={<Eye className="w-3.5 h-3.5 text-[#111312]" />}
                              className="h-7 text-xs px-2.5 border-[#DDE3EA] hover:bg-[#F7F9FB] text-[#1B2430]"
                            >
                              View Slip
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. VIEW: CORPORATE REGISTER (SUPER ADMIN & HR ADMIN)                     */}
      {/* ========================================================================= */}
      {(isSuperAdmin || (isHrAdmin && activeTab === "CORPORATE_REGISTER")) && (
        <div className="space-y-6">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                Total Slips Generated
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#1B2430]">{filteredCorporatePayroll.length}</span>
                <span className="text-xs text-[#697586]">records</span>
              </div>
              <p className="text-[11px] text-[#188038] mt-2 font-medium">
                Across {branches.length} company {branches.length === 1 ? "branch" : "branches"}
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                Gross Disbursed
              </span>
              <p className="text-2xl font-bold text-[#1B2430] mt-1 font-mono">
                {formatINR(totalGrossDisbursed)}
              </p>
              <p className="text-[11px] text-[#697586] mt-2">Before statutory deductions</p>
            </div>

            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                Statutory Deductions
              </span>
              <p className="text-2xl font-bold text-[#C62828] mt-1 font-mono">
                {formatINR(totalDeductionsDisbursed)}
              </p>
              <p className="text-[11px] text-[#697586] mt-2">EPF, ESIC, PT & TDS withheld</p>
            </div>

            <div className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
                Net Take-Home Disbursed
              </span>
              <p className="text-2xl font-bold text-[#188038] mt-1 font-mono">
                {formatINR(totalNetDisbursed)}
              </p>
              <p className="text-[11px] text-[#697586] mt-2">Credited via bank NEFT transfers</p>
            </div>
          </div>

          {/* Filter and Search Bar */}
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-[#DDE3EA] shadow-xs flex items-center gap-3 flex-wrap justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search employee name or code..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] placeholder-[#697586] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
              />
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 px-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
              >
                <option value="ALL">All Pay Months</option>
                {Array.from(new Set(effectivePayroll.map((p) => p.month)))
                  .sort()
                  .reverse()
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>

              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="h-9 px-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
              >
                <option value="ALL">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="h-9 px-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              {(selectedMonth !== "ALL" || selectedDept !== "ALL" || selectedBranch !== "ALL" || searchQuery) && (
                <button
                  onClick={resetFilters}
                  className="h-9 px-2.5 text-xs text-[#697586] hover:text-[#1B2430] hover:bg-[#F7F9FB] rounded-lg flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Payslips Table */}
          <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Branch & Dept</th>
                    <th className="py-3 px-4">Pay Period</th>
                    <th className="py-3 px-4">Gross Earnings</th>
                    <th className="py-3 px-4 text-[#C62828]">Deductions</th>
                    <th className="py-3 px-4 font-bold text-[#1B2430]">Net Take-Home</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE3EA]">
                  {filteredCorporatePayroll.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-16 text-center">
                        <div className="w-10 h-10 rounded-full bg-[#F7F9FB] flex items-center justify-center mx-auto mb-2 text-[#697586]">
                          <FileSpreadsheet className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-semibold text-[#1B2430]">No Payslips Found</p>
                        <p className="text-xs text-[#697586] mt-1">
                          No records match the selected month, branch, department, or search filters.
                        </p>
                        {(selectedMonth !== "ALL" || selectedDept !== "ALL" || selectedBranch !== "ALL" || searchQuery) && (
                          <button
                            onClick={resetFilters}
                            className="mt-3 text-xs text-[#111312] hover:underline font-medium"
                          >
                            Reset active filters
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredCorporatePayroll.map((p) => {
                      const emp = employees.find((e) => e.id === p.employeeId);
                      const dept = departments.find((d) => d.id === emp?.departmentId);
                      const branch = branches.find((b) => b.id === emp?.branchId);
                      return (
                        <tr key={p.id} className="hover:bg-[#F7F9FB] transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <Avatar
                                src={emp?.avatar}
                                name={`${emp?.firstName} ${emp?.lastName}`}
                                size="xs"
                              />
                              <div>
                                <span className="font-semibold text-[#1B2430] block text-xs">
                                  {emp?.firstName} {emp?.lastName}
                                </span>
                                <span className="text-[11px] text-[#697586] font-mono">{emp?.employeeCode}</span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-[#697586]">
                            <span className="text-[#1B2430] font-medium block">{dept?.name || "Operations"}</span>
                            <span className="text-[10px] text-[#697586]">{branch?.name || "Pune HQ"}</span>
                          </td>

                          <td className="py-3.5 px-4 font-medium text-[#1B2430]">
                            {p.monthName}
                          </td>

                          <td className="py-3.5 px-4 font-semibold text-[#1B2430] font-mono">
                            {formatINR(p.grossSalary)}
                          </td>

                          <td className="py-3.5 px-4 text-[#C62828] font-semibold font-mono">
                            -{formatINR(p.totalDeductions)}
                          </td>

                          <td className="py-3.5 px-4 font-bold text-[#1B2430] font-mono">
                            {formatINR(p.netSalary)}
                          </td>

                          <td className="py-3.5 px-4">
                            <Badge variant="success" size="sm" dot>
                              {p.status === "PROCESSED" ? "PAID" : p.status}
                            </Badge>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <Button
                                disabled={p.id.startsWith("temp-")}
                                title={
                                  p.id.startsWith("temp-")
                                    ? "Temporary UI-only payslip — email unavailable"
                                    : undefined
                                }
                                onClick={async () => {
                                  if (p.id.startsWith("temp-")) return;
                                  try {
                                    await apiRequest(`/payroll/payslips/${p.id}/send-email`, {
                                      method: "POST",
                                    });
                                    alert("Payslip sent to employee email!");
                                  } catch (err: any) {
                                    alert(err?.message || "Failed to send payslip");
                                  }
                                }}
                                variant="outline"
                                size="sm"
                                leftIcon={<Mail className="w-3.5 h-3.5 text-emerald-700" />}
                                className="h-7 text-xs px-2.5 border-[#DDE3EA] hover:bg-emerald-50 text-emerald-700 disabled:opacity-50"
                              >
                                Send Payslip
                              </Button>
                              <Button
                                onClick={() => setViewingRecord(p)}
                                variant="outline"
                                size="sm"
                                leftIcon={<Eye className="w-3.5 h-3.5 text-[#111312]" />}
                                className="h-7 text-xs px-2.5 border-[#DDE3EA] hover:bg-[#F7F9FB] text-[#1B2430]"
                              >
                                View Payslip
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL: DETAILED PAYSLIP PREVIEW & PDF DOWNLOAD                        */}
      {/* ========================================================================= */}
      <PayslipModal
        isOpen={!!viewingRecord}
        onClose={() => setViewingRecord(null)}
        payrollRecord={viewingRecord}
      />
    </div>
  );
}
