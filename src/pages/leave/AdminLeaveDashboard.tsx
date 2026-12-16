import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  FileText,
  Clock,
  CheckCircle2,
  Download,
  Search,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Calendar,
  BarChart3,
  ExternalLink,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { exportToCsv, formatDate } from "../../lib/utils";

function getCurrentFinancialYear(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1; // 1..12
  const startYear = m >= 4 ? y : y - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

function getFyRange(fy: string): { start: string; end: string } | null {
  if (fy === "ALL") return null;
  const startYear = Number(fy.split("-")[0]);
  if (!Number.isFinite(startYear)) return null;
  return {
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-31`,
  };
}

export interface AdminLeaveDashboardProps {
  onSwitchToPersonal?: () => void;
}

export function AdminLeaveDashboard({ onSwitchToPersonal }: AdminLeaveDashboardProps) {
  const {
    employees,
    branches,
    departments,
    leaveTypes,
    leaveBalances,
    leaveRequests,
  } = useHrms();
  const navigate = useNavigate();

  const currentFy = useMemo(() => getCurrentFinancialYear(), []);
  const fyOptions = useMemo(() => {
    const startY = Number(currentFy.split("-")[0]);
    return [
      `${startY}-${String(startY + 1).slice(-2)}`,
      `${startY - 1}-${String(startY).slice(-2)}`,
      "ALL",
    ];
  }, [currentFy]);

  // Header Filters
  const [selectedFy, setSelectedFy] = useState<string>(currentFy);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("ALL");

  // Employee Leave Balances Table Filters
  const [empSearch, setEmpSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"NAME_ASC" | "AVAIL_DESC" | "AVAIL_ASC">("NAME_ASC");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const branchMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b])),
    [branches]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.id, d])),
    [departments]
  );
  const leaveTypeMap = useMemo(
    () => new Map(leaveTypes.map((lt) => [lt.id, lt])),
    [leaveTypes]
  );

  // Active employees scoped by selected branch
  const activeEmployees = useMemo(() => {
    return employees.filter((e) => {
      const isActiveStatus =
        e.status === "ACTIVE" || e.status === "PROBATION" || e.status === "NOTICE_PERIOD";
      if (!isActiveStatus) return false;
      if (selectedBranchId !== "ALL" && e.branchId !== selectedBranchId) return false;
      return true;
    });
  }, [employees, selectedBranchId]);

  const activeEmpIdSet = useMemo(() => {
    const s = new Set<string>();
    activeEmployees.forEach((e) => {
      s.add(e.id);
      if (e.employeeCode) s.add(e.employeeCode);
    });
    return s;
  }, [activeEmployees]);

  // Leave requests scoped by Financial Year + Branch
  const scopedRequests = useMemo(() => {
    const range = getFyRange(selectedFy);
    return leaveRequests.filter((lr) => {
      if (selectedBranchId !== "ALL" && !activeEmpIdSet.has(lr.employeeId)) {
        return false;
      }
      if (range) {
        if (lr.fromDate < range.start || lr.fromDate > range.end) return false;
      }
      return true;
    });
  }, [leaveRequests, selectedFy, selectedBranchId, activeEmpIdSet]);

  // 4 KPIs
  const totalEmployeesCount = activeEmployees.length;
  const totalApplicationsCount = scopedRequests.length;
  const pendingApprovalsCount = scopedRequests.filter((l) => l.status === "PENDING").length;
  const approvedApplicationsCount = scopedRequests.filter((l) => l.status === "APPROVED").length;

  // Leave Distribution (Approved days by category)
  const distributionData = useMemo(() => {
    const categories = leaveTypes.filter((lt) => {
      const code = lt.code.toUpperCase();
      return code === "CL" || code === "EL" || code === "SL" || code === "AEL";
    });
    const rows = categories.map((lt) => {
      const approvedDays = scopedRequests
        .filter((l) => l.leaveTypeId === lt.id && l.status === "APPROVED")
        .reduce((sum, l) => sum + (l.days || 1), 0);
      return {
        id: lt.id,
        code: lt.code.toUpperCase(),
        name: lt.name,
        color: lt.color || "#1F8476",
        approvedDays,
      };
    });
    const totalApprovedDays = rows.reduce((sum, r) => sum + r.approvedDays, 0);
    return rows.map((r) => ({
      ...r,
      percent: totalApprovedDays > 0 ? Math.round((r.approvedDays / totalApprovedDays) * 100) : 0,
    }));
  }, [leaveTypes, scopedRequests]);

  // Upcoming Organisational Leaves (approved, fromDate >= today)
  const upcomingLeaves = useMemo(() => {
    const todayStr = new Date().toLocaleDateString("en-CA");
    return scopedRequests
      .filter((l) => l.status === "APPROVED" && l.fromDate >= todayStr)
      .sort((a, b) => a.fromDate.localeCompare(b.fromDate))
      .slice(0, 5);
  }, [scopedRequests]);

  // Employee Leave Balances rows (reusing existing leaveBalances + fallback)
  const clType = useMemo(() => leaveTypes.find((lt) => lt.code.toUpperCase() === "CL"), [leaveTypes]);
  const elType = useMemo(() => leaveTypes.find((lt) => lt.code.toUpperCase() === "EL"), [leaveTypes]);
  const slType = useMemo(() => leaveTypes.find((lt) => lt.code.toUpperCase() === "SL"), [leaveTypes]);

  const getEmpTypeBalance = (emp: (typeof employees)[number], lt?: (typeof leaveTypes)[number]) => {
    if (!lt) return { available: 0, used: 0, allocated: 0 };
    const dbBal = leaveBalances.find(
      (b) =>
        b.leaveTypeId === lt.id &&
        (b.employeeId === emp.id || b.employeeId === emp.employeeCode)
    );
    if (dbBal) {
      return {
        available: dbBal.available ?? 0,
        used: dbBal.used ?? 0,
        allocated: dbBal.allocated ?? lt.annualQuota,
      };
    }
    const used = leaveRequests
      .filter(
        (l) =>
          (l.employeeId === emp.id || l.employeeId === emp.employeeCode) &&
          l.leaveTypeId === lt.id &&
          l.status === "APPROVED"
      )
      .reduce((sum, l) => sum + (l.days || 1), 0);
    return {
      available: Math.max(0, lt.annualQuota - used),
      used,
      allocated: lt.annualQuota,
    };
  };

  const employeeBalanceRows = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    const filtered = activeEmployees
      .filter((emp) => {
        if (deptFilter !== "ALL" && emp.departmentId !== deptFilter) return false;
        if (q) {
          const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
          const code = (emp.employeeCode || "").toLowerCase();
          if (!fullName.includes(q) && !code.includes(q)) return false;
        }
        return true;
      })
      .map((emp) => {
        const cl = getEmpTypeBalance(emp, clType);
        const el = getEmpTypeBalance(emp, elType);
        const sl = getEmpTypeBalance(emp, slType);
        const totalAvailable =
          categoryFilter === "CL"
            ? cl.available
            : categoryFilter === "EL"
            ? el.available
            : categoryFilter === "SL"
            ? sl.available
            : cl.available + el.available + sl.available;
        return {
          emp,
          branchName: branchMap.get(emp.branchId)?.name || "—",
          deptName: deptMap.get(emp.departmentId)?.name || "—",
          cl,
          el,
          sl,
          totalAvailable,
        };
      });

    filtered.sort((a, b) => {
      if (sortBy === "AVAIL_DESC") return b.totalAvailable - a.totalAvailable;
      if (sortBy === "AVAIL_ASC") return a.totalAvailable - b.totalAvailable;
      return `${a.emp.firstName} ${a.emp.lastName}`.localeCompare(
        `${b.emp.firstName} ${b.emp.lastName}`
      );
    });

    return filtered;
  }, [
    activeEmployees,
    deptFilter,
    empSearch,
    categoryFilter,
    sortBy,
    clType,
    elType,
    slType,
    leaveBalances,
    leaveRequests,
    branchMap,
    deptMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(employeeBalanceRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = employeeBalanceRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const handleExportReport = () => {
    const headers = [
      "Employee",
      "Employee ID",
      "Branch",
      "Department",
      "CL Available",
      "CL Used",
      "EL Available",
      "EL Used",
      "SL Available",
      "SL Used",
      "Total Available",
    ];
    const rows = employeeBalanceRows.map((r) => [
      `${r.emp.firstName} ${r.emp.lastName}`,
      r.emp.employeeCode,
      r.branchName,
      r.deptName,
      String(r.cl.available),
      String(r.cl.used),
      String(r.el.available),
      String(r.el.used),
      String(r.sl.available),
      String(r.sl.used),
      String(r.totalAvailable),
    ]);
    exportToCsv(`leave-overview-${selectedFy}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* 1. PAGE HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#DDE3EA] dark:border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-[#111312] dark:text-white tracking-tight">
            Leave Management
          </h1>
          <p className="text-xs text-[#697586] dark:text-slate-400 mt-0.5">
            Organisation-wide leave overview, employee balances and approval monitoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSwitchToPersonal && (
            <Button
              variant="outline"
              size="sm"
              onClick={onSwitchToPersonal}
              className="h-9 rounded-xl text-xs border-[#DDE3EA] dark:border-slate-700"
            >
              My Leave Balances
            </Button>
          )}
          <select
            aria-label="Financial Year"
            value={selectedFy}
            onChange={(e) => setSelectedFy(e.target.value)}
            className="h-9 px-3 text-xs rounded-xl border border-[#DDE3EA] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#111312] dark:text-slate-100 font-medium focus:outline-none focus:border-[#1F8476]"
          >
            {fyOptions.map((fy) => (
              <option key={fy} value={fy}>
                {fy === "ALL" ? "All Years" : `FY ${fy}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Branch Filter"
            value={selectedBranchId}
            onChange={(e) => {
              setSelectedBranchId(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 text-xs rounded-xl border border-[#DDE3EA] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#111312] dark:text-slate-100 font-medium focus:outline-none focus:border-[#1F8476]"
          >
            <option value="ALL">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportReport}
            leftIcon={<Download className="w-3.5 h-3.5" />}
            className="h-9 rounded-xl text-xs border-[#DDE3EA] dark:border-slate-700"
          >
            Export Report
          </Button>
        </div>
      </div>

      {/* 2. FOUR ORGANISATION KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => navigate("/people/employees")}
          className="cursor-pointer rounded-2xl border border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-[#80B6A1] transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#697586] dark:text-slate-400">
              Total Employees
            </span>
            <Users className="w-4 h-4 text-[#1F8476]" />
          </div>
          <p className="text-2xl font-bold text-[#111312] dark:text-white mt-2 tabular-nums">
            {totalEmployeesCount}
          </p>
          <p className="text-[11px] text-[#697586] dark:text-slate-400 mt-1">
            {selectedBranchId === "ALL"
              ? "Across all branches"
              : branchMap.get(selectedBranchId)?.name || "Selected branch"}
          </p>
        </div>

        <div
          onClick={() => navigate("/leave/requests")}
          className="cursor-pointer rounded-2xl border border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-[#80B6A1] transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#697586] dark:text-slate-400">
              Total Applications
            </span>
            <FileText className="w-4 h-4 text-[#4B5D6B]" />
          </div>
          <p className="text-2xl font-bold text-[#111312] dark:text-white mt-2 tabular-nums">
            {totalApplicationsCount}
          </p>
          <p className="text-[11px] text-[#697586] dark:text-slate-400 mt-1">
            Applications received
          </p>
        </div>

        <div
          onClick={() => navigate("/leave/requests")}
          className={`cursor-pointer rounded-2xl border p-4 transition-colors ${
            pendingApprovalsCount > 0
              ? "border-amber-300 dark:border-amber-700/70 bg-amber-50/60 dark:bg-amber-950/20 hover:border-amber-400"
              : "border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#80B6A1]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#697586] dark:text-slate-400">
              Pending Approvals
            </span>
            <Clock
              className={`w-4 h-4 ${
                pendingApprovalsCount > 0 ? "text-amber-600" : "text-[#697586]"
              }`}
            />
          </div>
          <p className="text-2xl font-bold text-[#111312] dark:text-white mt-2 tabular-nums">
            {pendingApprovalsCount}
          </p>
          <p className="text-[11px] text-[#697586] dark:text-slate-400 mt-1">
            {pendingApprovalsCount > 0 ? "Awaiting manager signoff" : "All caught up"}
          </p>
        </div>

        <div
          onClick={() => navigate("/leave/requests")}
          className="cursor-pointer rounded-2xl border border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-[#80B6A1] transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#697586] dark:text-slate-400">
              Approved Applications
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-[#111312] dark:text-white mt-2 tabular-nums">
            {approvedApplicationsCount}
          </p>
          <p className="text-[11px] text-[#697586] dark:text-slate-400 mt-1">
            Successfully approved
          </p>
        </div>
      </div>

      {/* 3. TWO-COLUMN LAYOUT: LEAVE DISTRIBUTION + UPCOMING LEAVES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Leave Distribution */}
        <div className="rounded-2xl border border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-[#111312] dark:text-white">
                  Leave Distribution
                </h2>
                <p className="text-xs text-[#697586] dark:text-slate-400">
                  Approved leave utilisation by category.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/reports")}
                className="text-xs font-semibold text-[#1F8476] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                View Leave Reports <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {distributionData.length === 0 ? (
              <p className="text-xs text-[#697586] dark:text-slate-400 py-8 text-center">
                No leave categories configured.
              </p>
            ) : (
              <div className="space-y-4">
                {distributionData.map((item) => (
                  <div key={item.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#111312] dark:text-slate-100">
                        {item.code} – {item.name}
                      </span>
                      <span className="text-[#697586] dark:text-slate-400 tabular-nums">
                        <strong className="text-[#111312] dark:text-white">
                          {item.approvedDays}
                        </strong>{" "}
                        day{item.approvedDays === 1 ? "" : "s"} ({item.percent}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F0F4F8] dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${item.percent}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Upcoming Organisational Leaves */}
        <div className="rounded-2xl border border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-[#111312] dark:text-white">
                  Upcoming Leaves
                </h2>
                <p className="text-xs text-[#697586] dark:text-slate-400">
                  Employees with approved upcoming leave.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/leave/requests")}
                className="text-xs font-semibold text-[#1F8476] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                View All <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {upcomingLeaves.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#697586] dark:text-slate-400">
                No upcoming approved leaves scheduled.
              </div>
            ) : (
              <div className="divide-y divide-[#DDE3EA] dark:divide-slate-800">
                {upcomingLeaves.map((lr) => {
                  const emp = employees.find(
                    (e) => e.id === lr.employeeId || e.employeeCode === lr.employeeId
                  );
                  const branch = emp ? branchMap.get(emp.branchId)?.name : "—";
                  const lt = leaveTypeMap.get(lr.leaveTypeId);
                  const dateLabel =
                    lr.fromDate === lr.toDate
                      ? formatDate(lr.fromDate)
                      : `${formatDate(lr.fromDate)} – ${formatDate(lr.toDate)}`;

                  return (
                    <div
                      key={lr.id}
                      onClick={() => emp && navigate(`/people/employees/${emp.id}`)}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-[#F7F9FB] dark:hover:bg-slate-800/50 -mx-2 px-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111312] dark:text-slate-100 truncate">
                          {emp ? `${emp.firstName} ${emp.lastName}` : lr.employeeId}{" "}
                          <span className="font-mono text-[11px] text-[#697586] dark:text-slate-400">
                            ({emp?.employeeCode || lr.employeeId})
                          </span>
                        </p>
                        <p className="text-[11px] text-[#697586] dark:text-slate-400 truncate">
                          {branch} • {lt?.code || "Leave"} • {dateLabel}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-semibold text-[#111312] dark:text-slate-200 tabular-nums">
                          {lr.days}d
                        </span>
                        <Badge variant="success" size="sm">
                          Approved
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. EMPLOYEE LEAVE BALANCES (PROMINENT FULL-WIDTH SECTION) */}
      <div
        id="employee-leave-balances"
        className="rounded-2xl border border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111312] dark:text-white">
              Employee Leave Balances
            </h2>
            <p className="text-xs text-[#697586] dark:text-slate-400">
              Monitor available leave balances across all employees.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/people/employees")}
            className="text-xs font-semibold text-[#1F8476] hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
          >
            View All Employees <ExternalLink className="w-3 h-3" />
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={empSearch}
              onChange={(e) => {
                setEmpSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or employee ID..."
              className="w-full h-9 pl-8 pr-3 text-xs rounded-xl border border-[#DDE3EA] dark:border-slate-700 bg-[#F7F9FB] dark:bg-slate-800 text-[#111312] dark:text-slate-100 placeholder-[#697586] focus:outline-none focus:border-[#1F8476]"
            />
          </div>

          <select
            aria-label="Department Filter"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 text-xs rounded-xl border border-[#DDE3EA] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#111312] dark:text-slate-100 focus:outline-none focus:border-[#1F8476]"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Leave Category Filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 text-xs rounded-xl border border-[#DDE3EA] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#111312] dark:text-slate-100 focus:outline-none focus:border-[#1F8476]"
          >
            <option value="ALL">All Categories (Total)</option>
            <option value="CL">CL – Casual Leave</option>
            <option value="EL">EL – Earned Leave</option>
            <option value="SL">SL – Sick Leave</option>
          </select>

          <select
            aria-label="Sort Balances"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="h-9 px-3 text-xs rounded-xl border border-[#DDE3EA] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#111312] dark:text-slate-100 focus:outline-none focus:border-[#1F8476]"
          >
            <option value="NAME_ASC">Sort: Name (A–Z)</option>
            <option value="AVAIL_DESC">Sort: Available (High–Low)</option>
            <option value="AVAIL_ASC">Sort: Available (Low–High)</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-[#DDE3EA] dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs border-collapse min-w-[760px]">
            <thead className="bg-[#F7F9FB] dark:bg-slate-800/70 border-b border-[#DDE3EA] dark:border-slate-800 text-[#697586] dark:text-slate-400 font-semibold">
              <tr>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Employee ID</th>
                <th className="py-2.5 px-3">Branch</th>
                <th className="py-2.5 px-3">CL Balance</th>
                <th className="py-2.5 px-3">EL Balance</th>
                <th className="py-2.5 px-3">SL Balance</th>
                <th className="py-2.5 px-3">Total Available</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE3EA] dark:divide-slate-800">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-xs text-[#697586] dark:text-slate-400"
                  >
                    No employees match the current filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => (
                  <tr
                    key={row.emp.id}
                    onClick={() => navigate(`/people/employees/${row.emp.id}?tab=leave`)}
                    className="cursor-pointer hover:bg-[#F7F9FB] dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#111312] dark:text-slate-100">
                        {row.emp.firstName} {row.emp.lastName}
                      </p>
                      <p className="text-[11px] text-[#697586] dark:text-slate-400">
                        {row.deptName}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#4B5D6B] dark:text-slate-300">
                      {row.emp.employeeCode}
                    </td>
                    <td className="py-2.5 px-3 text-[#4B5D6B] dark:text-slate-300">
                      {row.branchName}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <span className="font-semibold text-[#111312] dark:text-white">
                        {row.cl.available}
                      </span>
                      <span className="text-[11px] text-[#697586] dark:text-slate-400">
                        {" "}
                        / {row.cl.allocated} ({row.cl.used} used)
                      </span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <span className="font-semibold text-[#111312] dark:text-white">
                        {row.el.available}
                      </span>
                      <span className="text-[11px] text-[#697586] dark:text-slate-400">
                        {" "}
                        / {row.el.allocated} ({row.el.used} used)
                      </span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <span className="font-semibold text-[#111312] dark:text-white">
                        {row.sl.available}
                      </span>
                      <span className="text-[11px] text-[#697586] dark:text-slate-400">
                        {" "}
                        / {row.sl.allocated} ({row.sl.used} used)
                      </span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E9F5F3] dark:bg-emerald-950/50 text-[#1F8476] dark:text-emerald-400">
                        {row.totalAvailable} d
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/people/employees/${row.emp.id}?tab=leave`);
                        }}
                        className="text-xs font-semibold text-[#1F8476] hover:underline"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between text-xs text-[#697586] dark:text-slate-400">
          <span>
            Showing{" "}
            {employeeBalanceRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, employeeBalanceRows.length)} of{" "}
            {employeeBalanceRows.length} employees
          </span>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 mr-2">
              <span>Rows:</span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-7 px-2 text-xs rounded-lg border border-[#DDE3EA] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#111312] dark:text-slate-100 focus:outline-none focus:border-[#1F8476]"
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
              className="h-7 px-2.5 text-xs rounded-lg"
            >
              Prev
            </Button>
            <span className="px-2 font-medium text-[#111312] dark:text-slate-200">
              {safePage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
              className="h-7 px-2.5 text-xs rounded-lg"
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      {/* 5. LEAVE POLICY SUMMARY (COMPACT) */}
      <div className="rounded-2xl border border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1F8476]" />
            <h2 className="text-sm font-bold text-[#111312] dark:text-white">
              Leave Policy Summary
            </h2>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/leave/policies")}
            className="h-8 text-xs rounded-xl"
          >
            Manage Policy
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {leaveTypes
            .filter((lt) => lt.code.toUpperCase() !== "LWP" && lt.code.toUpperCase() !== "LOP")
            .map((lt) => {
              const code = lt.code.toUpperCase();
              const accrualText =
                code === "CL"
                  ? "1 day every 45 days"
                  : code === "EL"
                  ? "1 day every month"
                  : code === "SL"
                  ? "4 days every 6 months (Jan 1 & Jun 1)"
                  : `+${lt.monthlyAccrual}/mo`;
              const restrictionText =
                code === "CL"
                  ? "Max 2 days at a time • No carry-fwd"
                  : code === "EL"
                  ? "Max 2 instances/yr • Carry-fwd: max 9 days"
                  : code === "SL"
                  ? "Medical cert required if > 2 days"
                  : lt.carryForwardMax
                  ? `Carry-fwd: max ${lt.carryForwardMax} days`
                  : "No carry-fwd";

              return (
                <div
                  key={lt.id}
                  className="p-3 rounded-xl border border-[#DDE3EA] dark:border-slate-800 bg-[#F7F9FB] dark:bg-slate-800/50 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#111312] dark:text-white">
                      {lt.code}
                    </span>
                    <span className="text-[11px] font-semibold text-[#1F8476]">
                      {lt.annualQuota} days/yr
                    </span>
                  </div>
                  <p className="font-medium text-[#4B5D6B] dark:text-slate-300 truncate">
                    {lt.name}
                  </p>
                  <p className="text-[11px] text-[#697586] dark:text-slate-400">
                    {accrualText}
                  </p>
                  <p className="text-[11px] text-[#697586] dark:text-slate-400">
                    {restrictionText}
                  </p>
                </div>
              );
            })}
        </div>
      </div>

      {/* 6. QUICK ACCESS / NAVIGATION */}
      <div className="rounded-2xl border border-[#DDE3EA] dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#697586] dark:text-slate-400">
          Quick Access
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/leave/requests")}
            className="h-8 text-xs rounded-xl"
          >
            Review Leave Requests
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              document
                .getElementById("employee-leave-balances")
                ?.scrollIntoView({ behavior: "smooth" })
            }
            className="h-8 text-xs rounded-xl"
          >
            Employee Leave Balances
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/reports")}
            leftIcon={<BarChart3 className="w-3.5 h-3.5" />}
            className="h-8 text-xs rounded-xl"
          >
            Leave Reports
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/leave/policies")}
            className="h-8 text-xs rounded-xl"
          >
            Leave Policy Configuration
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/leave/requests")}
            leftIcon={<Calendar className="w-3.5 h-3.5" />}
            className="h-8 text-xs rounded-xl"
          >
            Leave History
          </Button>
        </div>
      </div>
    </div>
  );
}
