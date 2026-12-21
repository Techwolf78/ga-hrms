import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  Calendar,
  AlertCircle,
  FileText,
  Users,
  Building2,
  Check,
  Sparkles,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { useHrms } from "../../lib/hrmsContext";
import { getApplicableHolidaysForEmployee, getUpcomingHolidays } from "../../lib/holidayUtils";
import { useAuth } from "../../lib/authContext";
import { KpiCard } from "../../components/ui/KpiCard";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader, CardTitle, CardContent } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { formatDate } from "../../lib/utils";
import { AdminLeaveDashboard } from "./AdminLeaveDashboard";

export interface LeaveOverviewPageProps {
  onOpenApplyLeave?: () => void;
}

export function LeaveOverviewPage({ onOpenApplyLeave }: LeaveOverviewPageProps) {
  const { leaveRequests, leaveTypes, leaveBalances, employees, holidays, branches } = useHrms();
  const { user } = useAuth();
  const navigate = useNavigate();

  const role = user?.role || "EMPLOYEE";
  const isSuperAdmin = role === "SUPER_ADMIN";
  const isHrAdmin = role === "HR_ADMIN";
  const isManager = role === "MANAGER";
  const isEmployee = role === "EMPLOYEE";
  const isAdmin = isSuperAdmin || isHrAdmin;
  const [managerTab, setManagerTab] = useState<"MY" | "TEAM">("MY");
  const [adminTab, setAdminTab] = useState<"MY" | "ORG">(isSuperAdmin ? "ORG" : "MY");
  const [selectedOrgEmployeeId, setSelectedOrgEmployeeId] = useState<string>("ALL");
  const showPersonalView = isEmployee || (isManager && managerTab === "MY") || (isHrAdmin && adminTab === "MY");

  // Resolved current employee identity
  const currentEmployee = useMemo(() => {
    if (!user?.employeeId) return null;
    return (
      employees.find(
        (e) => e.id === user.employeeId || e.employeeCode === user.employeeId
      ) || null
    );
  }, [employees, user]);

  // Direct reports for Manager
  const directReports = useMemo(() => {
    if (!currentEmployee) return [];
    return employees.filter(
      (e) =>
        e.managerId === currentEmployee.id ||
        e.managerId === user?.employeeId ||
        (currentEmployee && e.departmentId === currentEmployee.departmentId && e.id !== currentEmployee.id)
    );
  }, [employees, currentEmployee, user?.employeeId]);

  // Personal leaves for Employee / Manager
  const myLeaves = useMemo(() => {
    const targetId = currentEmployee?.id || user?.employeeId || "EMP-1004";
    const targetCode = currentEmployee?.employeeCode || "EMP-1004";
    return leaveRequests.filter((l) => l.employeeId === targetId || l.employeeId === targetCode);
  }, [leaveRequests, currentEmployee, user?.employeeId]);

  // Upcoming team leaves for Manager (direct reports only)
  const teamUpcomingLeaves = useMemo(() => {
    return leaveRequests.filter(
      (l) =>
        directReports.some((dr) => dr.id === l.employeeId || dr.employeeCode === l.employeeId) &&
        l.status === "APPROVED" &&
        l.fromDate >= new Date().toLocaleDateString("en-CA")
    );
  }, [leaveRequests, directReports]);

  // Manager pending approvals count
  const managerPendingCount = useMemo(() => {
    return leaveRequests.filter(
      (l) => l.status === "PENDING" && directReports.some((dr) => dr.id === l.employeeId || dr.employeeCode === l.employeeId)
    ).length;
  }, [leaveRequests, directReports]);

  // Corporate stats for Admin (optionally scoped to a single employee)
  const selectedOrgEmployee = useMemo(
    () =>
      selectedOrgEmployeeId === "ALL"
        ? null
        : employees.find((e) => e.id === selectedOrgEmployeeId) || null,
    [employees, selectedOrgEmployeeId]
  );

  const scopedCorporateLeaves = useMemo(() => {
    if (!selectedOrgEmployee) return leaveRequests;
    return leaveRequests.filter(
      (l) =>
        l.employeeId === selectedOrgEmployee.id ||
        l.employeeId === selectedOrgEmployee.employeeCode
    );
  }, [leaveRequests, selectedOrgEmployee]);

  const totalRequests = scopedCorporateLeaves.length;
  const pendingRequests = scopedCorporateLeaves.filter((l) => l.status === "PENDING").length;
  const approvedRequests = scopedCorporateLeaves.filter((l) => l.status === "APPROVED").length;
  const rejectedRequests = scopedCorporateLeaves.filter((l) => l.status === "REJECTED").length;

  // Chart data: Leave by type (Corporate / Scoped Employee)
  const leaveByTypeData = leaveTypes
    .filter((type) => type.code !== "LWP" && type.code !== "LOP")
    .map((type) => {
    const count = scopedCorporateLeaves.filter((l) => l.leaveTypeId === type.id && l.status === "APPROVED").length;
    return {
      name: type.code,
      fullName: type.name,
      requests: count,
      quota: type.annualQuota,
      color: type.color,
    };
  });

  const upcomingLeavesCorporate = scopedCorporateLeaves.filter(
    (l) => l.status === "APPROVED" && l.fromDate >= new Date().toLocaleDateString("en-CA")
  );

  // Compute personal balance quota
  const myBalances = useMemo(() => {
    const targetId = currentEmployee?.id || user?.employeeId || "EMP-1004";
    const targetCode = currentEmployee?.employeeCode || "EMP-1004";
    return leaveTypes
      .filter((lt) => lt.code !== "LWP" && lt.code !== "LOP")
      .map((lt) => {
      const used = leaveRequests
        .filter((l) => (l.employeeId === targetId || l.employeeId === targetCode) && l.leaveTypeId === lt.id && l.status === "APPROVED")
        .reduce((sum, l) => sum + (l.days || 1), 0);
      const pending = leaveRequests
        .filter((l) => (l.employeeId === targetId || l.employeeId === targetCode) && l.leaveTypeId === lt.id && l.status === "PENDING")
        .reduce((sum, l) => sum + (l.days || 1), 0);
      const bal = (leaveBalances ?? []).find(
        (b: any) => (b.employeeId === targetId || b.employeeId === targetCode) && b.leaveTypeId === lt.id
      );
      const accumulated = (bal as any)?.accumulated ?? 0;
      const allocated = bal?.allocated ?? lt.annualQuota;
      const usedCount = bal?.used ?? used;
      const pendingCount = bal?.pending ?? pending;
      const accPending = lt.code === "EL" ? Math.min(accumulated, pendingCount) : 0;
      const curPending = pendingCount - accPending;
      const available =
        lt.code === "EL"
          ? Math.max(0, allocated - usedCount - curPending)
          : bal?.available ?? Math.max(0, accumulated + allocated - usedCount - pendingCount);
      return {
        ...lt,
        accumulated: Math.max(0, accumulated - accPending),
        accPending,
        allocated,
        used: usedCount,
        pending: curPending,
        available,
      };
    });
  }, [leaveTypes, leaveBalances, leaveRequests, currentEmployee, user?.employeeId]);

  return (
    <div className="space-y-4">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER (Employee / Manager / HR Personal view)                    */}
      {/* ========================================================================= */}
      {!(isAdmin && adminTab === "ORG") && (
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight whitespace-nowrap">
            {showPersonalView
              ? "My Leave Balances & Entitlements"
              : isManager
              ? "Team Leave & Coverage Dashboard"
              : "Corporate Leave & Time-Off Overview"}
          </h1>
          <p className="text-xs sm:text-sm text-[#697586] mt-0.5 truncate hidden sm:block">
            {showPersonalView
              ? "Track your statutory casual, sick, and earned leave quotas, and submit time-off requests."
              : isManager
              ? "Monitor direct reports' scheduled absences, team shift coverage, and process leave requests."
              : `Monitor organizational leave utilization, pending approvals, and statutory quota balances across ${branches.length} ${branches.length === 1 ? "branch" : "branches"}.`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap overflow-x-auto scrollbar-none shrink-0 py-0.5">
          {isHrAdmin && (
            <div className="flex items-center bg-[#F7F9FB] p-0.5 rounded-xl border border-[#DDE3EA] mr-1">
              <button
                type="button"
                onClick={() => setAdminTab("MY")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  adminTab === "MY"
                    ? "bg-white text-[#111312] shadow-xs"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                My Leave
              </button>
              <button
                type="button"
                onClick={() => setAdminTab("ORG")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  adminTab === "ORG"
                    ? "bg-white text-[#111312] shadow-xs"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                Org Overview
              </button>
            </div>
          )}
          {isManager && (
            <div className="flex items-center bg-[#F7F9FB] p-0.5 rounded-xl border border-[#DDE3EA] mr-1">
              <button
                type="button"
                onClick={() => setManagerTab("MY")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  managerTab === "MY"
                    ? "bg-white text-[#111312] shadow-xs"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                My Leave
              </button>
              <button
                type="button"
                onClick={() => setManagerTab("TEAM")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  managerTab === "TEAM"
                    ? "bg-white text-[#111312] shadow-xs"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                Team Coverage
              </button>
            </div>
          )}
          {isAdmin && (isSuperAdmin || adminTab === "ORG") && (
            <Button
              onClick={() => navigate("/leave/policies")}
              variant="outline"
              size="sm"
              className="h-8 text-xs whitespace-nowrap px-2.5 sm:px-3 shrink-0 border-[#DDE3EA] hover:bg-[#F7F9FB] text-[#1B2430]"
              leftIcon={<ShieldCheck className="w-3.5 h-3.5 text-[#111312]" />}
            >
              Leave Policies
            </Button>
          )}

          {isAdmin && !showPersonalView && (
            <select
              aria-label="Filter leave overview by employee"
              value={selectedOrgEmployeeId}
              onChange={(e) => setSelectedOrgEmployeeId(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-lg border border-[#DDE3EA] bg-white font-medium text-[#1B2430] focus:outline-none focus:border-[#111312]"
            >
              <option value="ALL">All Employees ({employees.length})</option>
              {employees
                .slice()
                .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
                .map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.firstName} {emp.lastName} ({emp.employeeCode})
                  </option>
                ))}
            </select>
          )}

          <Button
            onClick={() => navigate("/leave/requests")}
            variant="outline"
            size="sm"
            className="h-8 text-xs whitespace-nowrap px-2.5 sm:px-3 shrink-0 border-[#DDE3EA] hover:bg-[#F7F9FB] text-[#1B2430]"
            leftIcon={<CalendarCheck2 className="w-3.5 h-3.5 text-[#111312]" />}
          >
            {isEmployee
              ? "My Leave Applications"
              : isManager
              ? `Team Requests (${managerPendingCount})`
              : "Review Requests"}
          </Button>

          {onOpenApplyLeave && !isSuperAdmin && (
            <Button
              onClick={onOpenApplyLeave}
              variant="primary"
              size="sm"
              className="h-8 text-xs font-bold whitespace-nowrap px-3 sm:px-3.5 bg-[#A3E635] hover:bg-[#BEF264] text-[#111312] rounded-xl shadow-xs shrink-0"
              leftIcon={<CalendarPlus className="w-3.5 h-3.5 text-white" />}
            >
              Apply for Leave
            </Button>
          )}
        </div>
      </div>
      )}

      {/* ========================================================================= */}
      {/* 2. VIEW: EMPLOYEE SELF-SERVICE ("My Leave Balances")                      */}
      {/* ========================================================================= */}
      {showPersonalView && (
        <div className="space-y-6">
          {/* A. Personal Leave Balance Cards */}
          <div>
            <h2 className="text-sm font-bold text-[#1B2430] uppercase tracking-wider mb-3">
              Statutory Leave Entitlements (FY {(() => {
                const now = new Date();
                const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
                return `${startYear}–${String(startYear + 1).slice(-2)}`;
              })()})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {myBalances.slice(0, 4).map((policy) => {
                const percentAvailable =
                  policy.allocated > 0
                    ? Math.round((policy.available / policy.allocated) * 100)
                    : 0;
                return (
                  <div
                    key={policy.id}
                    className="p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-xs hover:border-[#80B6A1] transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: policy.color }}
                          />
                          <span className="font-bold text-xs text-[#1B2430]">{policy.code}</span>
                        </div>
                        <Badge variant="cyan" size="sm">
                          {policy.isPaid ? "Paid" : "Unpaid"}
                        </Badge>
                      </div>

                      <p className="text-xs font-semibold text-[#1B2430] mt-2 truncate">
                        {policy.name}
                      </p>

                      <div className="mt-3 flex items-baseline justify-between">
                        <div>
                          <span className="text-2xl font-bold text-[#1B2430] font-mono">
                            {policy.available}
                          </span>
                          <span className="text-xs text-[#697586] ml-1">days left</span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#111312]">
                          {percentAvailable}% available
                        </span>
                      </div>

                      {/* Visual progress bar */}
                      <div className="w-full h-1.5 rounded-full bg-[#F0F4F8] mt-2 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${percentAvailable}%`,
                            backgroundColor: policy.color || "#111312",
                          }}
                        />
                      </div>
                    </div>

                    <div className="pt-3 mt-3 border-t border-[#DDE3EA] flex items-center justify-between text-[11px] text-[#697586]">
                      <span>Used: <strong className="text-[#1B2430]">{policy.used}d</strong></span>
                      {policy.pending > 0 && (
                        <span className="text-[#E69F00] font-semibold">
                          Pending: {policy.pending}d
                        </span>
                      )}
                      <span>Quota: {policy.allocated}d</span>
                    </div>
                  </div>
                );
              })}
              {(() => {
                const elPolicy = myBalances.find((p) => p.code === "EL") as any;
                if (!elPolicy) return null;
                const accDays = elPolicy.accumulated ?? 0;
                const accPct = Math.min(100, Math.round((accDays / 9) * 100));
                return (
                  <div className="bg-white rounded-xl border border-[#DDE3EA] p-4 shadow-[0_2px_10px_rgba(3,45,66,0.03)] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                          <span className="text-[12px] font-bold text-[#1B2430] uppercase tracking-wider">
                            ACCUMULATED EL
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          Carry Forward
                        </span>
                      </div>
                      <p className="text-[13px] font-semibold text-[#697586] mb-1">
                        Accumulated Earned Leave
                      </p>
                      <div className="flex items-baseline justify-between mb-2">
                        <span className="text-2xl font-bold text-[#1B2430]">
                          {accDays} <span className="text-[12px] font-medium text-[#697586]">days left</span>
                        </span>
                        <span className="text-[11px] font-bold text-[#697586]">
                          Max: 9d
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-[#EFF3F6] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500 transition-all duration-300"
                          style={{ width: `${accPct}%` }}
                        />
                      </div>
                    </div>
                    <div className="pt-3 mt-3 border-t border-[#DDE3EA] flex items-center justify-between text-[11px] text-[#697586]">
                      <span>Used first on EL</span>
                      {(elPolicy.accPending ?? 0) > 0 && (
                        <span className="text-[#E69F00] font-semibold">
                          Pending: {elPolicy.accPending}d
                        </span>
                      )}
                      <span>Cap: 9d / yr</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* B. Two Column Grid: Personal Leave History + Official Holidays */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Recent Personal Leave Requests (2 cols) */}
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>My Recent Leave Applications</CardTitle>
                    <p className="text-xs text-[#697586] mt-0.5">
                      Status of your submitted vacation, casual, and sick leave requests.
                    </p>
                  </div>
                  {onOpenApplyLeave && !isSuperAdmin && (
                    <Button
                      onClick={onOpenApplyLeave}
                      variant="outline"
                      size="sm"
                      className="text-xs border-[#DDE3EA] hover:bg-[#F7F9FB]"
                    >
                      + New Request
                    </Button>
                  )}
                </CardHeader>
                <CardContent>
                  {myLeaves.length === 0 ? (
                    <div className="text-center py-12 text-[#697586]">
                      <CalendarCheck2 className="w-8 h-8 mx-auto text-[#111312] mb-2" />
                      <p className="font-semibold text-xs text-[#1B2430]">No Leave Applications Found</p>
                      <p className="text-[11px] text-[#697586] mt-0.5">
                        You have not submitted any time-off requests for this fiscal cycle.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                            <th className="pb-2.5">Category</th>
                            <th className="pb-2.5">Dates</th>
                            <th className="pb-2.5">Days</th>
                            <th className="pb-2.5">Reason</th>
                            <th className="pb-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DDE3EA]">
                          {myLeaves.map((l) => {
                            const lt = leaveTypes.find((t) => t.id === l.leaveTypeId);
                            return (
                              <tr key={l.id} className="hover:bg-[#F7F9FB] transition-colors">
                                <td className="py-2.5 font-semibold text-[#1B2430]">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="w-2 h-2 rounded-full"
                                      style={{ backgroundColor: lt?.color || "#111312" }}
                                    />
                                    <span>{lt?.name || "Leave"}</span>
                                  </div>
                                </td>
                                <td className="py-2.5 text-[#1B2430]">
                                  {formatDate(l.fromDate)}
                                  {l.fromDate !== l.toDate && ` → ${formatDate(l.toDate)}`}
                                </td>
                                <td className="py-2.5 font-bold text-[#1B2430]">{l.days}d</td>
                                <td className="py-2.5 text-[#697586] max-w-xs truncate" title={l.reason}>
                                  {l.reason}
                                </td>
                                <td className="py-2.5">
                                  <Badge
                                    variant={
                                      l.status === "APPROVED"
                                        ? "success"
                                        : l.status === "REJECTED"
                                        ? "danger"
                                        : "warning"
                                    }
                                    size="sm"
                                    dot
                                  >
                                    {l.status === "PENDING"
                                      ? "Pending"
                                      : l.status === "APPROVED"
                                      ? "Approved"
                                      : "Rejected"}
                                  </Badge>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Upcoming Official Holidays (1 col) */}
            <div>
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#111312]" />
                    <CardTitle>Upcoming Holidays</CardTitle>
                  </div>
                  <Badge variant="neutral" size="sm">
                    {new Date().getFullYear()}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  {getUpcomingHolidays(
                    getApplicableHolidaysForEmployee(holidays, currentEmployee),
                    undefined,
                    4
                  ).map((h) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB] flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#1B2430]">{h.name}</p>
                        <p className="text-[11px] text-[#697586]">{formatDate(h.date)}</p>
                      </div>
                      <Badge variant={h.isOptional ? "warning" : "success"} size="sm">
                        {h.isOptional ? "Optional" : "Public"}
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. VIEW: MANAGER ("Team Coverage & Leave Approvals")                      */}
      {/* ========================================================================= */}
      {isManager && managerTab === "TEAM" && (
        <div className="space-y-6">
          {/* Action Alert for Manager if Pending Requests */}
          {managerPendingCount > 0 && (
            <div className="bg-[#FEF7E0] border border-[#FEEFC3] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#FEEFC3] flex items-center justify-center text-[#E69F00] shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#1B2430]">
                    {managerPendingCount} Direct Report Leave Request{managerPendingCount > 1 ? "s" : ""} Awaiting Your Review
                  </p>
                  <p className="text-xs text-[#697586]">
                    Please process pending vacation applications to ensure roster continuity.
                  </p>
                </div>
              </div>
              <Button
                onClick={() => navigate("/leave/requests")}
                variant="primary"
                size="sm"
                className="bg-[#A3E635] hover:bg-[#BEF264] text-[#111312] rounded-xl text-xs"
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              >
                Review Team Leaves
              </Button>
            </div>
          )}

          {/* Grid: Left Team Vacation Schedule (2 cols), Right Manager Personal Quota (1 col) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Team Vacations Schedule (2 cols) */}
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Team Upcoming Leaves &amp; Coverage</CardTitle>
                    <p className="text-xs text-[#697586] mt-0.5">
                      Direct reports scheduled on approved leave over the next 14 days.
                    </p>
                  </div>
                  <Badge variant="cyan" size="sm">
                    {teamUpcomingLeaves.length} Team Members
                  </Badge>
                </CardHeader>
                <CardContent>
                  {teamUpcomingLeaves.length === 0 ? (
                    <div className="text-center py-12 text-[#697586]">
                      <Users className="w-8 h-8 mx-auto text-[#111312] mb-2" />
                      <p className="font-semibold text-xs text-[#1B2430]">Full Team Coverage Active</p>
                      <p className="text-[11px] text-[#697586] mt-0.5">
                        None of your direct reports have scheduled absences in the next two weeks.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {teamUpcomingLeaves.map((l) => {
                        const emp = employees.find((e) => e.id === l.employeeId);
                        const lt = leaveTypes.find((t) => t.id === l.leaveTypeId);
                        return (
                          <div
                            key={l.id}
                            className="p-3 bg-white rounded-xl border border-[#DDE3EA] flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-3">
                              <Avatar
                                src={emp?.avatar}
                                name={`${emp?.firstName} ${emp?.lastName}`}
                                size="sm"
                              />
                              <div>
                                <span className="font-semibold text-[#1B2430] block">
                                  {emp?.firstName} {emp?.lastName}
                                </span>
                                <span className="text-[11px] text-[#697586]">
                                  {formatDate(l.fromDate)} → {formatDate(l.toDate)} ({l.days} days)
                                </span>
                              </div>
                            </div>
                            <div className="text-right">
                              <Badge variant="success" size="sm">
                                {lt?.code || "Approved"}
                              </Badge>
                              <span className="text-[10px] text-[#697586] block mt-1 italic max-w-xs truncate">
                                "{l.reason}"
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Manager Personal Quotas (1 col) */}
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>My Personal Quotas</CardTitle>
                  {onOpenApplyLeave && !isSuperAdmin && (
                    <Button
                      onClick={onOpenApplyLeave}
                      variant="outline"
                      size="sm"
                      className="text-xs border-[#DDE3EA]"
                    >
                      Apply
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-3">
                  {myBalances.slice(0, 3).map((policy) => (
                    <div
                      key={policy.id}
                      className="p-3 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB] flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#1B2430]">{policy.name}</p>
                        <p className="text-[11px] text-[#697586]">Used: {policy.used} / {policy.allocated}d</p>
                      </div>
                      <div className="text-right">
                        <span className="text-base font-bold text-[#1B2430] font-mono">
                          {policy.available}
                        </span>
                        <span className="text-[10px] text-[#697586] block">days left</span>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. VIEW: SUPER ADMIN & HR ADMIN ("Corporate Leave Overview")              */}
      {/* ========================================================================= */}
      {isAdmin && adminTab === "ORG" && (
        <AdminLeaveDashboard
          onSwitchToPersonal={isHrAdmin ? () => setAdminTab("MY") : undefined}
        />
      )}
    </div>
  );
}
