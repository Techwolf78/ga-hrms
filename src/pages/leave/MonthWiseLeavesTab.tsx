import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  RotateCcw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { filterVisibleEmployees } from "../../lib/employeeStatus";
import { useAuth } from "../../lib/authContext";
import { useToast } from "../../lib/toastContext";
import { apiRequest } from "../../lib/apiClient";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { exportToCsv, formatDate } from "../../lib/utils";

interface MonthlyLeaveItem {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  employeeAvatar: string;
  departmentId: string;
  departmentName: string;
  leaveTypeId: string;
  leaveTypeName: string;
  leaveTypeCode: string;
  leaveTypeColor: string;
  fromDate: string;
  toDate: string;
  days: number;
  isHalfDay: boolean;
  halfDaySession: string | null;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  appliedDate: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
}

interface MonthBucket {
  key: string;
  label: string;
  appliedCount: number;
  appliedDays: number;
  approvedCount: number;
  approvedDays: number;
  pendingCount: number;
  pendingDays: number;
  rejectedCount: number;
  rejectedDays: number;
  requests: MonthlyLeaveItem[];
}

interface MonthlySummaryResponse {
  year: number;
  mode: "calendar" | "fy";
  startDate: string;
  endDate: string;
  totals: {
    appliedCount: number;
    appliedDays: number;
    approvedCount: number;
    approvedDays: number;
    pendingCount: number;
    pendingDays: number;
    rejectedCount: number;
    rejectedDays: number;
  };
  months: MonthBucket[];
}

export function MonthWiseLeavesTab() {
  const { leaveTypes, departments, employees: allEmployees } = useHrms();
  const employees = useMemo(() => filterVisibleEmployees(allEmployees), [allEmployees]);
  const { user } = useAuth();
  const toast = useToast();

  const role = user?.role || "EMPLOYEE";
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const isManager = role === "MANAGER";
  const isEmployee = role === "EMPLOYEE";

  const now = useMemo(() => new Date(), []);
  const currentCalYear = now.getFullYear();
  const currentFyStart = now.getMonth() >= 3 ? currentCalYear : currentCalYear - 1;

  const [mode, setMode] = useState<"calendar" | "fy">("calendar");
  const [selectedYear, setSelectedYear] = useState<number>(currentCalYear);
  const [scope, setScope] = useState<"ALL" | "MY">(isEmployee ? "MY" : "ALL");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedDept, setSelectedDept] = useState<string>("ALL");
  const [selectedEmpId, setSelectedEmpId] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [data, setData] = useState<MonthlySummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(() => new Set());

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rejectingItem, setRejectingItem] = useState<MonthlyLeaveItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const yearOptions = useMemo(() => {
    const base = mode === "fy" ? currentFyStart : currentCalYear;
    return [base - 2, base - 1, base, base + 1];
  }, [mode, currentCalYear, currentFyStart]);

  const handleModeChange = (nextMode: "calendar" | "fy") => {
    setMode(nextMode);
    setSelectedYear(nextMode === "fy" ? currentFyStart : currentCalYear);
  };

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        year: String(selectedYear),
        mode,
        scope,
      });
      if (selectedType !== "ALL") params.set("leaveTypeId", selectedType);
      if (isAdmin && scope === "ALL") {
        if (selectedDept !== "ALL") params.set("departmentId", selectedDept);
        if (selectedEmpId !== "ALL") params.set("employeeId", selectedEmpId);
      }
      const res = await apiRequest<MonthlySummaryResponse>(
        `/leaves/monthly-summary?${params.toString()}`
      );
      setData(res);
      // Auto-expand the current month if present and nothing expanded yet
      const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      setExpandedMonths((prev) => {
        if (prev.size > 0) return prev;
        const hasCurrent = res.months.some((m) => m.key === currentMonthKey && m.appliedCount > 0);
        if (hasCurrent) return new Set([currentMonthKey]);
        const firstNonEmpty = res.months.find((m) => m.appliedCount > 0);
        return firstNonEmpty ? new Set([firstNonEmpty.key]) : new Set();
      });
    } catch (err: any) {
      setError(err?.message || "Failed to load month-wise leave summary.");
    } finally {
      setLoading(false);
    }
  }, [selectedYear, mode, scope, selectedType, isAdmin, selectedDept, selectedEmpId, now]);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  const toggleMonth = (key: string) => {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const filteredMonths = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.months;
    return data.months.map((m) => {
      const matching = m.requests.filter(
        (r) =>
          r.employeeName.toLowerCase().includes(q) ||
          r.employeeCode.toLowerCase().includes(q) ||
          r.leaveTypeName.toLowerCase().includes(q) ||
          r.reason.toLowerCase().includes(q)
      );
      const bucket = {
        ...m,
        appliedCount: 0,
        appliedDays: 0,
        approvedCount: 0,
        approvedDays: 0,
        pendingCount: 0,
        pendingDays: 0,
        rejectedCount: 0,
        rejectedDays: 0,
        requests: matching,
      };
      for (const r of matching) {
        bucket.appliedCount += 1;
        bucket.appliedDays = Number((bucket.appliedDays + r.days).toFixed(2));
        if (r.status === "APPROVED") {
          bucket.approvedCount += 1;
          bucket.approvedDays = Number((bucket.approvedDays + r.days).toFixed(2));
        } else if (r.status === "PENDING") {
          bucket.pendingCount += 1;
          bucket.pendingDays = Number((bucket.pendingDays + r.days).toFixed(2));
        } else {
          bucket.rejectedCount += 1;
          bucket.rejectedDays = Number((bucket.rejectedDays + r.days).toFixed(2));
        }
      }
      return bucket;
    });
  }, [data, searchQuery]);

  const totals = useMemo(() => {
    if (!data) {
      return {
        appliedCount: 0,
        appliedDays: 0,
        approvedCount: 0,
        approvedDays: 0,
        pendingCount: 0,
        pendingDays: 0,
        rejectedCount: 0,
        rejectedDays: 0,
      };
    }
    if (!searchQuery.trim()) return data.totals;
    return filteredMonths.reduce(
      (acc, m) => ({
        appliedCount: acc.appliedCount + m.appliedCount,
        appliedDays: Number((acc.appliedDays + m.appliedDays).toFixed(2)),
        approvedCount: acc.approvedCount + m.approvedCount,
        approvedDays: Number((acc.approvedDays + m.approvedDays).toFixed(2)),
        pendingCount: acc.pendingCount + m.pendingCount,
        pendingDays: Number((acc.pendingDays + m.pendingDays).toFixed(2)),
        rejectedCount: acc.rejectedCount + m.rejectedCount,
        rejectedDays: Number((acc.rejectedDays + m.rejectedDays).toFixed(2)),
      }),
      {
        appliedCount: 0,
        appliedDays: 0,
        approvedCount: 0,
        approvedDays: 0,
        pendingCount: 0,
        pendingDays: 0,
        rejectedCount: 0,
        rejectedDays: 0,
      }
    );
  }, [data, filteredMonths, searchQuery]);

  const canReviewItem = (item: MonthlyLeaveItem) => {
    if (item.status !== "PENDING") return false;
    if (scope === "MY" || isEmployee) return false;
    if (item.employeeId === user?.employeeId) return false;
    return isAdmin || isManager;
  };

  const handleReview = async (
    id: string,
    decision: "APPROVED" | "REJECTED",
    reason?: string
  ) => {
    setReviewingId(id);
    try {
      await apiRequest(`/leaves/requests/${id}/review`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          ...(decision === "REJECTED" ? { rejectionReason: reason } : {}),
        }),
      });
      toast.success(
        decision === "APPROVED" ? "Leave request approved." : "Leave request declined."
      );
      await fetchSummary();
    } catch (err: any) {
      toast.error(err?.message || "Failed to review leave request.");
    } finally {
      setReviewingId(null);
      setRejectingItem(null);
      setRejectionReason("");
    }
  };

  const handleExportCsv = () => {
    const labelSuffix = mode === "fy" ? `FY${selectedYear}-${String(selectedYear + 1).slice(-2)}` : String(selectedYear);
    const headers = [
      "Month",
      "Applied Count",
      "Applied Days",
      "Approved Count",
      "Approved Days",
      "Pending Count",
      "Pending Days",
      "Rejected Count",
      "Rejected Days",
    ];
    const rows = filteredMonths.map((m) => [
      m.label,
      String(m.appliedCount),
      String(m.appliedDays),
      String(m.approvedCount),
      String(m.approvedDays),
      String(m.pendingCount),
      String(m.pendingDays),
      String(m.rejectedCount),
      String(m.rejectedDays),
    ]);
    exportToCsv(`month-wise-leaves-${labelSuffix}.csv`, headers, rows);
  };

  const resetFilters = () => {
    setSelectedType("ALL");
    setSelectedDept("ALL");
    setSelectedEmpId("ALL");
    setSearchQuery("");
  };

  return (
    <div className="space-y-4">
      {/* KPI Totals Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-3.5 sm:p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#697586]">Total Applied</span>
            <Calendar className="w-4 h-4 text-[#111312]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#1B2430] tabular-nums">
              {totals.appliedCount}
            </span>
            <span className="text-xs text-[#697586]">{totals.appliedDays} days</span>
          </div>
        </div>
        <div className="p-3.5 sm:p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#697586]">Approved</span>
            <CheckCircle2 className="w-4 h-4 text-[#188038]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#188038] tabular-nums">
              {totals.approvedCount}
            </span>
            <span className="text-xs text-[#697586]">{totals.approvedDays} days</span>
          </div>
        </div>
        <div className="p-3.5 sm:p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#697586]">Pending</span>
            <Clock className="w-4 h-4 text-[#E69F00]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#B06D00] tabular-nums">
              {totals.pendingCount}
            </span>
            <span className="text-xs text-[#697586]">{totals.pendingDays} days</span>
          </div>
        </div>
        <div className="p-3.5 sm:p-4 rounded-2xl border border-[#DDE3EA] bg-white shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#697586]">Rejected</span>
            <XCircle className="w-4 h-4 text-[#C62828]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#C62828] tabular-nums">
              {totals.rejectedCount}
            </span>
            <span className="text-xs text-[#697586]">{totals.rejectedDays} days</span>
          </div>
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="bg-white p-3.5 rounded-2xl border border-[#DDE3EA] shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-[#F7F9FB] p-0.5 rounded-xl border border-[#DDE3EA]">
            <button
              type="button"
              onClick={() => handleModeChange("calendar")}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                mode === "calendar"
                  ? "bg-white text-[#111312] shadow-xs"
                  : "text-[#697586] hover:text-[#111312]"
              }`}
            >
              Calendar Year
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("fy")}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                mode === "fy"
                  ? "bg-white text-[#111312] shadow-xs"
                  : "text-[#697586] hover:text-[#111312]"
              }`}
            >
              Financial Year
            </button>
          </div>

          <select
            aria-label="Select Year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl font-semibold text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312]"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {mode === "fy" ? `FY ${y}-${String(y + 1).slice(-2)}` : `CY ${y}`}
              </option>
            ))}
          </select>

          {(isManager || role === "HR_ADMIN") && (
            <div className="inline-flex bg-[#F7F9FB] p-0.5 rounded-xl border border-[#DDE3EA]">
              <button
                type="button"
                onClick={() => setScope("ALL")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  scope === "ALL"
                    ? "bg-white text-[#111312] shadow-xs"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                {isAdmin ? "All Org" : "Team"}
              </button>
              <button
                type="button"
                onClick={() => setScope("MY")}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  scope === "MY"
                    ? "bg-white text-[#111312] shadow-xs"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                My Leaves
              </button>
            </div>
          )}

          <select
            aria-label="Leave Type Filter"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312]"
          >
            <option value="ALL">All Leave Types</option>
            {leaveTypes.map((lt) => (
              <option key={lt.id} value={lt.id}>
                {lt.name} ({lt.code})
              </option>
            ))}
          </select>

          {isAdmin && scope === "ALL" && (
            <>
              <select
                aria-label="Department Filter"
                value={selectedDept}
                onChange={(e) => {
                  setSelectedDept(e.target.value);
                  setSelectedEmpId("ALL");
                }}
                className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312]"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Employee Filter"
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] max-w-[190px] focus:bg-white focus:outline-none focus:border-[#111312]"
              >
                <option value="ALL">All Employees</option>
                {employees
                  .filter((e) => selectedDept === "ALL" || e.departmentId === selectedDept)
                  .slice()
                  .sort((a, b) =>
                    `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
                  )
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.firstName} {e.lastName} ({e.employeeCode})
                    </option>
                  ))}
              </select>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#697586] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, code, reason..."
              className="h-8.5 w-48 pl-8 pr-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] placeholder-[#697586] focus:bg-white focus:outline-none focus:border-[#111312]"
            />
          </div>

          {(selectedType !== "ALL" ||
            selectedDept !== "ALL" ||
            selectedEmpId !== "ALL" ||
            searchQuery) && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-8.5 px-2 text-xs text-[#697586] hover:text-[#1B2430] hover:bg-[#F7F9FB] rounded-lg flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={!data}
            leftIcon={<Download className="w-3.5 h-3.5" />}
            className="h-8.5 text-xs"
          >
            Export CSV
          </Button>
        </div>
      </div>

      <p className="text-[11px] text-[#697586] px-1">
        Applications are grouped by their leave start date (<code>fromDate</code>) month. Click any
        month row to inspect individual applications and approval details.
      </p>

      {/* Month-Wise Table */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-2xs overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs text-[#697586]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading month-wise leave summary...</span>
          </div>
        ) : error ? (
          <div className="py-10 px-4 text-center text-xs text-red-600">{error}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4">Applied</th>
                  <th className="py-3 px-4">Approved</th>
                  <th className="py-3 px-4">Pending</th>
                  <th className="py-3 px-4">Rejected</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE3EA]">
                {filteredMonths.map((month) => {
                  const isExpanded = expandedMonths.has(month.key);
                  const hasRows = month.requests.length > 0;
                  return (
                    <React.Fragment key={month.key}>
                      <tr
                        onClick={() => hasRows && toggleMonth(month.key)}
                        className={`transition-colors ${
                          hasRows ? "cursor-pointer hover:bg-[#F7F9FB]" : "opacity-65"
                        } ${isExpanded ? "bg-[#F7F9FB]/70" : ""}`}
                      >
                        <td className="py-3.5 px-4 font-bold text-[#1B2430]">
                          <div className="flex items-center gap-2">
                            {hasRows ? (
                              isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-[#1F8476]" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-[#697586]" />
                              )
                            ) : (
                              <span className="w-4 inline-block" />
                            )}
                            <span>{month.label}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <span className="font-bold text-[#1B2430]">{month.appliedCount}</span>
                          <span className="text-[#697586] ml-1.5">({month.appliedDays}d)</span>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <span className="font-semibold text-[#188038]">{month.approvedCount}</span>
                          <span className="text-[#697586] ml-1.5">({month.approvedDays}d)</span>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          {month.pendingCount > 0 ? (
                            <Badge variant="warning" size="sm">
                              {month.pendingCount} ({month.pendingDays}d)
                            </Badge>
                          ) : (
                            <span className="text-[#697586]">0 (0d)</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <span
                            className={
                              month.rejectedCount > 0
                                ? "font-semibold text-[#C62828]"
                                : "text-[#697586]"
                            }
                          >
                            {month.rejectedCount}
                          </span>
                          <span className="text-[#697586] ml-1.5">({month.rejectedDays}d)</span>
                        </td>
                        <td className="py-3.5 px-4 text-right text-[11px] font-semibold text-[#1F8476]">
                          {hasRows ? (isExpanded ? "Hide" : `View ${month.requests.length}`) : "—"}
                        </td>
                      </tr>

                      {isExpanded && hasRows && (
                        <tr>
                          <td colSpan={6} className="p-0 bg-[#FAFCFD]">
                            <div className="overflow-x-auto border-t border-[#EDF1F6]">
                              <table className="w-full text-left text-[11px] border-collapse">
                                <thead>
                                  <tr className="bg-[#F0F4F8]/70 text-[#4B5D6B] uppercase tracking-wider font-semibold">
                                    {!isEmployee && <th className="py-2.5 px-4">Employee</th>}
                                    <th className="py-2.5 px-4">Leave Type</th>
                                    <th className="py-2.5 px-4">Dates</th>
                                    <th className="py-2.5 px-4">Days</th>
                                    <th className="py-2.5 px-4">Reason</th>
                                    <th className="py-2.5 px-4">Status</th>
                                    <th className="py-2.5 px-4">Approval Info</th>
                                    <th className="py-2.5 px-4 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#EDF1F6]">
                                  {month.requests.map((item) => (
                                    <tr key={item.id} className="hover:bg-white transition-colors">
                                      {!isEmployee && (
                                        <td className="py-2.5 px-4">
                                          <div className="flex items-center gap-2">
                                            <Avatar
                                              src={item.employeeAvatar || undefined}
                                              name={item.employeeName}
                                              size="xs"
                                            />
                                            <div>
                                              <p className="font-semibold text-[#1B2430]">
                                                {item.employeeName}
                                              </p>
                                              <p className="text-[10px] font-mono text-[#697586]">
                                                {item.employeeCode} · {item.departmentName}
                                              </p>
                                            </div>
                                          </div>
                                        </td>
                                      )}
                                      <td className="py-2.5 px-4">
                                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B2430]">
                                          <span
                                            className="w-2 h-2 rounded-full shrink-0"
                                            style={{
                                              backgroundColor: item.leaveTypeColor || "#111312",
                                            }}
                                          />
                                          {item.leaveTypeName}
                                        </span>
                                      </td>
                                      <td className="py-2.5 px-4 whitespace-nowrap text-[#1B2430]">
                                        {formatDate(item.fromDate)}
                                        {item.fromDate !== item.toDate &&
                                          ` → ${formatDate(item.toDate)}`}
                                      </td>
                                      <td className="py-2.5 px-4 font-bold text-[#1B2430]">
                                        {item.days}d{item.isHalfDay ? " (Half)" : ""}
                                      </td>
                                      <td
                                        className="py-2.5 px-4 text-[#697586] max-w-[200px] truncate"
                                        title={item.reason}
                                      >
                                        {item.reason}
                                      </td>
                                      <td className="py-2.5 px-4">
                                        <Badge
                                          variant={
                                            item.status === "APPROVED"
                                              ? "success"
                                              : item.status === "REJECTED"
                                              ? "danger"
                                              : "warning"
                                          }
                                          size="sm"
                                          dot
                                        >
                                          {item.status === "PENDING"
                                            ? "Pending"
                                            : item.status === "APPROVED"
                                            ? "Approved"
                                            : "Rejected"}
                                        </Badge>
                                      </td>
                                      <td className="py-2.5 px-4 text-[#697586]">
                                        {item.reviewedBy ? (
                                          <div>
                                            <p className="font-medium text-[#1B2430]">
                                              {item.reviewedBy}
                                            </p>
                                            <p className="text-[10px]">
                                              {item.reviewedAt
                                                ? formatDate(item.reviewedAt.slice(0, 10))
                                                : ""}
                                            </p>
                                            {item.rejectionReason && (
                                              <p
                                                className="text-[10px] text-[#C62828] max-w-[160px] truncate"
                                                title={item.rejectionReason}
                                              >
                                                {item.rejectionReason}
                                              </p>
                                            )}
                                          </div>
                                        ) : (
                                          <span>Awaiting review</span>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                        {canReviewItem(item) ? (
                                          <div className="inline-flex items-center gap-1.5">
                                            <Button
                                              size="sm"
                                              variant="primary"
                                              isLoading={reviewingId === item.id}
                                              onClick={() => void handleReview(item.id, "APPROVED")}
                                              className="h-6.5 text-[11px] px-2 font-bold bg-[#A3E635] hover:bg-[#BEF264] text-[#111312] rounded-lg"
                                              leftIcon={<Check className="w-3 h-3" />}
                                            >
                                              Approve
                                            </Button>
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              disabled={reviewingId === item.id}
                                              onClick={() => {
                                                setRejectingItem(item);
                                                setRejectionReason(
                                                  "Operational exigencies require roster coverage."
                                                );
                                              }}
                                              className="h-6.5 text-[11px] px-2 text-[#C62828] border-[#FAD2CF] hover:bg-[#FCE8E6] rounded-lg"
                                              leftIcon={<X className="w-3 h-3" />}
                                            >
                                              Reject
                                            </Button>
                                          </div>
                                        ) : (
                                          <span className="text-[10px] text-[#697586] italic">
                                            {item.status === "PENDING" ? "In review" : "Done"}
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={!!rejectingItem}
        onClose={() => setRejectingItem(null)}
        title="Decline Leave Application"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#697586]">
            {rejectingItem
              ? `Declining ${rejectingItem.employeeName}'s ${rejectingItem.leaveTypeName} (${rejectingItem.days}d).`
              : ""}
          </p>
          <div>
            <label className="block text-xs font-semibold text-[#1B2430] mb-1">
              Reason for Declining
            </label>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full text-xs p-2.5 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB] text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312]"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#DDE3EA]">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRejectingItem(null)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={!!reviewingId}
              onClick={() =>
                rejectingItem &&
                void handleReview(rejectingItem.id, "REJECTED", rejectionReason)
              }
              className="text-xs bg-[#C62828] text-white hover:bg-rose-700"
            >
              Confirm Decline
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
