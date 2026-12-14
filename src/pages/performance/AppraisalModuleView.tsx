import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  HelpCircle,
  LayoutDashboard,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { Input } from "../../components/ui/Input";
import {
  computeReferenceAverage,
  getRatingLabel,
} from "../../lib/appraisalEngine";
import { EmployeeAppraisalRecord } from "../../types/hrms";
import { KraTemplatesTab } from "./KraTemplatesTab";
import { KraAssignmentModal } from "./KraAssignmentModal";

type PortalTab =
  | "OVERVIEW"
  | "TEMPLATES"
  | "ASSIGNMENTS"
  | "EMPLOYEE"
  | "MANAGER"
  | "HR"
  | "MANAGEMENT";

export function AppraisalModuleView() {
  const {
    employees,
    departments,
    designations,
    appraisalCycles,
    kraAssignments,
    employeeAppraisals,
    attendance: attendanceRecords,
    leaveRequests,
    createAppraisalCycle,
    updateCycleStatus,
    acknowledgeKraAssignment,
    clarifyKraAssignment,
    reopenSelfAssessment,
    submitAppraisalStep,
    submitHrEvaluation,
    submitFinalDecision,
    publishAppraisal,
  } = useHrms();
  const { user } = useAuth();

  const role = user?.role || "EMPLOYEE";
  const isSuperAdmin = role === "SUPER_ADMIN";
  const isHrAdmin = role === "HR_ADMIN";
  const isAdmin = isSuperAdmin || isHrAdmin;
  const isManager = role === "MANAGER";

  const currentEmployee = useMemo(
    () =>
      employees.find(
        (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
      ) || null,
    [employees, user]
  );

  const [portalTab, setPortalTab] = useState<PortalTab>(
    isAdmin ? "OVERVIEW" : isManager ? "MANAGER" : "EMPLOYEE"
  );
  const [selectedCycleId, setSelectedCycleId] = useState<string>(
    appraisalCycles[0]?.id || ""
  );

  useEffect(() => {
    if (
      appraisalCycles.length > 0 &&
      (!selectedCycleId || !appraisalCycles.some((c) => c.id === selectedCycleId))
    ) {
      const active = appraisalCycles.find((c) => c.status === "ACTIVE");
      setSelectedCycleId(active?.id || appraisalCycles[0].id);
    }
  }, [appraisalCycles, selectedCycleId]);

  const activeCycle = useMemo(
    () => appraisalCycles.find((c) => c.id === selectedCycleId),
    [appraisalCycles, selectedCycleId]
  );

  // Subordinates (reporting hierarchy + headed department members if Department Head)
  const subordinateIds = useMemo(() => {
    const set = new Set<string>();
    if (!currentEmployee) return set;
    const selfIds = [currentEmployee.id, currentEmployee.employeeCode];
    const visited = new Set<string>(selfIds);
    const queue = [...selfIds];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const e of employees) {
        if (e.managerId === cur && !visited.has(e.id)) {
          visited.add(e.id);
          set.add(e.id);
          set.add(e.employeeCode);
          queue.push(e.id, e.employeeCode);
        }
      }
    }
    const headedDeptIds = new Set(
      departments
        .filter((d) => d.headEmployeeId && selfIds.includes(d.headEmployeeId))
        .map((d) => d.id)
    );
    if (headedDeptIds.size > 0) {
      for (const e of employees) {
        if (headedDeptIds.has(e.departmentId) && !visited.has(e.id)) {
          set.add(e.id);
          set.add(e.employeeCode);
        }
      }
    }
    return set;
  }, [employees, departments, currentEmployee]);

  const scopedEmployees = useMemo(() => {
    const active = employees.filter((e) => e.status === "ACTIVE");
    if (isAdmin) return active;
    if (isManager) return active.filter((e) => subordinateIds.has(e.id));
    return currentEmployee ? [currentEmployee] : [];
  }, [employees, isAdmin, isManager, subordinateIds, currentEmployee]);

  // Modals
  const [isCycleModalOpen, setIsCycleModalOpen] = useState(false);
  const [cycleName, setCycleName] = useState("");
  const [cycleDesc, setCycleDesc] = useState("");
  const [startDate, setStartDate] = useState("2026-07-01");
  const [endDate, setEndDate] = useState("2026-12-31");

  const [kraModalEmpId, setKraModalEmpId] = useState<string | undefined>(undefined);
  const [isKraModalOpen, setIsKraModalOpen] = useState(false);

  const [isClarifyModalOpen, setIsClarifyModalOpen] = useState(false);
  const [clarifyNote, setClarifyNote] = useState("");

  const [reopenTarget, setReopenTarget] = useState<EmployeeAppraisalRecord | null>(null);
  const [reopenReason, setReopenReason] = useState("");
  const [reopenStepOrder, setReopenStepOrder] = useState(1);

  const [assignmentSearch, setAssignmentSearch] = useState("");
  const [assignmentDeptFilter, setAssignmentDeptFilter] = useState("ALL");

  const [activeRecord, setActiveRecord] = useState<EmployeeAppraisalRecord | null>(null);
  const [reviewRating, setReviewRating] = useState(4);
  const [reviewComments, setReviewComments] = useState("");
  const [hrObs, setHrObs] = useState("");
  const [hrDisciplinary, setHrDisciplinary] = useState("None");
  const [finalRating, setFinalRating] = useState(4.3);
  const [debouncedFinalRating, setDebouncedFinalRating] = useState(4.3);
  const [incrementRec, setIncrementRec] = useState("10% Annual Increment");
  const [promoRec, setPromoRec] = useState("None");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedFinalRating(finalRating);
    }, 450);
    return () => clearTimeout(timer);
  }, [finalRating]);

  const cycleRecords = useMemo(
    () => employeeAppraisals.filter((r) => r.cycleId === selectedCycleId),
    [employeeAppraisals, selectedCycleId]
  );

  const myRecord = useMemo(
    () =>
      currentEmployee
        ? cycleRecords.find(
            (r) =>
              r.employeeId === currentEmployee.id ||
              r.employeeId === currentEmployee.employeeCode
          )
        : undefined,
    [cycleRecords, currentEmployee]
  );

  const myAssignment = useMemo(
    () =>
      currentEmployee
        ? kraAssignments.find(
            (k) =>
              k.cycleId === selectedCycleId &&
              (k.employeeId === currentEmployee.id ||
                k.employeeId === currentEmployee.employeeCode)
          )
        : undefined,
    [kraAssignments, currentEmployee, selectedCycleId]
  );

  const myKras = myAssignment?.items || [];

  const getEmployeeAssignment = (empId: string, empCode: string) =>
    kraAssignments.find(
      (k) =>
        k.cycleId === selectedCycleId &&
        (k.employeeId === empId || k.employeeId === empCode)
    );

  const missingKraEmployees = useMemo(() => {
    return scopedEmployees.filter((e) => {
      const a = getEmployeeAssignment(e.id, e.employeeCode);
      return !a || a.items.length === 0;
    });
  }, [scopedEmployees, kraAssignments, selectedCycleId]);

  const deptCoverage = useMemo(() => {
    const map = new Map<string, { name: string; total: number; assigned: number }>();
    for (const e of scopedEmployees) {
      const deptName = departments.find((d) => d.id === e.departmentId)?.name || "General";
      const cur = map.get(e.departmentId) || { name: deptName, total: 0, assigned: 0 };
      cur.total += 1;
      const a = getEmployeeAssignment(e.id, e.employeeCode);
      if (a && a.items.length > 0) cur.assigned += 1;
      map.set(e.departmentId, cur);
    }
    return Array.from(map.entries()).map(([id, v]) => ({ id, ...v }));
  }, [scopedEmployees, departments, kraAssignments, selectedCycleId]);

  const teamPendingRecords = useMemo(
    () =>
      cycleRecords.filter((rec) =>
        rec.workflowSteps.some(
          (s) =>
            s.stageRole === "MANAGER" &&
            s.status === "ACTIVE" &&
            (isAdmin ||
              s.reviewerEmployeeId === currentEmployee?.id ||
              s.reviewerEmployeeId === currentEmployee?.employeeCode)
        )
      ),
    [cycleRecords, currentEmployee, isAdmin]
  );

  const hrPendingRecords = useMemo(
    () => cycleRecords.filter((r) => r.status === "HR_REVIEW_PENDING"),
    [cycleRecords]
  );

  const managementPendingRecords = useMemo(
    () => cycleRecords.filter((r) => r.status === "MANAGEMENT_REVIEW_PENDING"),
    [cycleRecords]
  );

  const approvedUnpublished = useMemo(
    () => cycleRecords.filter((r) => r.status === "APPROVED"),
    [cycleRecords]
  );

  const filteredAssignmentsList = useMemo(() => {
    const q = assignmentSearch.trim().toLowerCase();
    return scopedEmployees.filter((e) => {
      if (assignmentDeptFilter !== "ALL" && e.departmentId !== assignmentDeptFilter) {
        return false;
      }
      if (!q) return true;
      const fullName = `${e.firstName} ${e.lastName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q)
      );
    });
  }, [scopedEmployees, assignmentSearch, assignmentDeptFilter]);

  const handleExportCsv = () => {
    const headers = [
      "Employee ID",
      "Employee Name",
      "Designation",
      "Status",
      "Reference Avg",
      "Final Rating",
      "Increment Rec",
    ];
    const rows = cycleRecords.map((r) => [
      r.employeeId,
      r.employeeName,
      r.designationTitle,
      r.status,
      computeReferenceAverage(r.assessments, r.hrEvaluation).toString(),
      r.finalDecision?.finalRating?.toString() || "-",
      r.finalDecision?.incrementRecommendation || "-",
    ]);
    const csv = [headers, ...rows].map((row) => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `appraisal_report_${selectedCycleId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getEmployeeAttendanceStats = (empId: string) => {
    const recs = (attendanceRecords || []).filter((a) => a.employeeId === empId);
    const present = recs.filter((a) => a.status === "PRESENT" || a.status === "LATE").length;
    const late = recs.filter((a) => a.status === "LATE").length;
    const absent = recs.filter((a) => a.status === "ABSENT").length;
    const pct = recs.length > 0 ? Math.round((present / recs.length) * 100) : 100;
    const leaves = (leaveRequests || [])
      .filter((l) => l.employeeId === empId && l.status === "APPROVED")
      .reduce((sum, l) => sum + l.days, 0);
    return { pct, late, absent, leaves };
  };

  const openAssignModal = (empId?: string) => {
    setKraModalEmpId(empId);
    setIsKraModalOpen(true);
  };

  const tabs = [
    ...(isAdmin || isManager
      ? [
          { id: "OVERVIEW" as PortalTab, label: "Overview", icon: LayoutDashboard },
          { id: "ASSIGNMENTS" as PortalTab, label: "KRA Assignments", icon: ClipboardList },
        ]
      : []),
    ...(isAdmin ? [{ id: "TEMPLATES" as PortalTab, label: "KRA Templates", icon: Plus }] : []),
    { id: "EMPLOYEE" as PortalTab, label: "My Performance", icon: UserCheck },
    ...(isManager || isAdmin
      ? [{ id: "MANAGER" as PortalTab, label: "Team Appraisals", icon: Users }]
      : []),
    ...(isAdmin ? [{ id: "HR" as PortalTab, label: "HR & Cycles", icon: ShieldCheck }] : []),
    ...(isSuperAdmin
      ? [{ id: "MANAGEMENT" as PortalTab, label: "Management Review", icon: Award }]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* Top Role-Gated Navigation & Cycle Selector */}
      <div className="bg-white p-3.5 rounded-2xl border border-[#DDE3EA] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = portalTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPortalTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? "bg-[#111312] text-white shadow-xs"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Calendar className="w-4 h-4 text-[#697586]" />
          <select
            value={selectedCycleId}
            onChange={(e) => setSelectedCycleId(e.target.value)}
            className="h-9 px-3 text-xs font-semibold bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg text-[#111312]"
          >
            {appraisalCycles.length === 0 ? (
              <option value="">No Cycles Yet</option>
            ) : (
              appraisalCycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.status})
                </option>
              ))
            )}
          </select>
          {isAdmin && (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={handleExportCsv}
            >
              Export CSV
            </Button>
          )}
        </div>
      </div>

      {/* OVERVIEW TAB (Admin / Manager) */}
      {portalTab === "OVERVIEW" && (isAdmin || isManager) && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Department Coverage */}
            <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#111312]">Department KRA Coverage</h3>
                  <p className="text-xs text-[#697586]">
                    {scopedEmployees.length - missingKraEmployees.length} of {scopedEmployees.length} employees have KRAs assigned
                  </p>
                </div>
                <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => openAssignModal()}>
                  Assign KRA
                </Button>
              </div>
              <div className="space-y-2.5">
                {deptCoverage.map((d) => {
                  const pct = d.total > 0 ? Math.round((d.assigned / d.total) * 100) : 0;
                  return (
                    <div key={d.id} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-[#111312]">
                        <span>{d.name}</span>
                        <span>{d.assigned} / {d.total}</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#F0F4F8] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#111312]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Missing KRA Exceptions */}
            <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className={`w-4 h-4 ${missingKraEmployees.length > 0 ? "text-amber-500" : "text-emerald-600"}`} />
                <div>
                  <h3 className="text-sm font-bold text-[#111312]">
                    Missing KRA Exceptions ({missingKraEmployees.length})
                  </h3>
                  <p className="text-xs text-[#697586]">
                    Employees without KRAs will not receive appraisal forms when a cycle activates.
                  </p>
                </div>
              </div>

              {missingKraEmployees.length === 0 ? (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 p-3 rounded-xl">
                  All scoped active employees have KRAs assigned for this cycle.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {missingKraEmployees.map((emp) => (
                    <div
                      key={emp.id}
                      className="p-2.5 rounded-xl bg-amber-50/50 border border-amber-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#111312] truncate">
                          {emp.firstName} {emp.lastName} ({emp.employeeCode})
                        </div>
                        <div className="text-[11px] text-[#697586] truncate">
                          {departments.find((d) => d.id === emp.departmentId)?.name} •{" "}
                          {designations.find((d) => d.id === emp.designationId)?.title || "Employee"}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => openAssignModal(emp.id)}
                      >
                        Assign KRA
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* KRA TEMPLATES TAB (Admin only) */}
      {portalTab === "TEMPLATES" && isAdmin && <KraTemplatesTab />}

      {/* EMPLOYEE KRA ASSIGNMENTS TAB (Admin / Manager) */}
      {portalTab === "ASSIGNMENTS" && (isAdmin || isManager) && (
        <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#111312]">Employee KRA / KPI Assignments</h3>
              <p className="text-xs text-[#697586]">
                Assign from templates, validate 100% weightage, and track employee acknowledgement or revisions.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="text"
                value={assignmentSearch}
                onChange={(e) => setAssignmentSearch(e.target.value)}
                placeholder="Search employee..."
                className="h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-[#F7F9FB]"
              />
              {isAdmin && (
                <select
                  value={assignmentDeptFilter}
                  onChange={(e) => setAssignmentDeptFilter(e.target.value)}
                  className="h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-[#F7F9FB]"
                >
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586]">
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">KRAs</th>
                  <th className="py-2.5 px-3">Status &amp; Version</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE3EA]">
                {filteredAssignmentsList.map((emp) => {
                  const assignment = getEmployeeAssignment(emp.id, emp.employeeCode);
                  const count = assignment?.items.length || 0;
                  const status = assignment?.status || (count > 0 ? "DRAFT" : "MISSING");
                  const isSelf =
                    currentEmployee &&
                    (emp.id === currentEmployee.id || emp.employeeCode === currentEmployee.employeeCode);

                  return (
                    <tr key={emp.id} className="hover:bg-[#F7F9FB]">
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#111312]">
                          {emp.firstName} {emp.lastName}
                        </div>
                        <div className="text-[11px] text-[#697586]">{emp.employeeCode}</div>
                      </td>
                      <td className="py-3 px-3 text-[#697586]">
                        {departments.find((d) => d.id === emp.departmentId)?.name || "-"}
                      </td>
                      <td className="py-3 px-3">
                        {count > 0 ? (
                          <span>{count} item(s)</span>
                        ) : (
                          <span className="text-amber-600 font-semibold">Pending</span>
                        )}
                        {assignment?.clarificationNote && (
                          <div className="text-[11px] text-amber-700 mt-0.5">
                            Clarification: "{assignment.clarificationNote}"
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F7F9FB] border border-[#DDE3EA]">
                          {status} {assignment?.version ? `• v${assignment.version}` : ""}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {(!isSelf || isAdmin) && selectedCycleId && (
                          <Button
                            size="sm"
                            variant={count > 0 ? "secondary" : "primary"}
                            onClick={() => openAssignModal(emp.id)}
                          >
                            {status === "LOCKED" || status === "ACKNOWLEDGED"
                              ? "Revise / View"
                              : count > 0
                              ? "Edit KRAs"
                              : "Assign KRA"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MY PERFORMANCE TAB (Employee / All roles self-view) */}
      {portalTab === "EMPLOYEE" && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-bold text-[#111312]">My Assigned KRAs &amp; KPIs</h3>
                <p className="text-xs text-[#697586]">
                  {myAssignment
                    ? `Version v${myAssignment.version || 1} • Status: ${myAssignment.status || "PUBLISHED"}`
                    : "Assigned by your Reporting Manager for this cycle."}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {myAssignment &&
                  myAssignment.status === "PUBLISHED" &&
                  !myAssignment.acknowledgedAt && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<HelpCircle className="w-3.5 h-3.5" />}
                        onClick={() => setIsClarifyModalOpen(true)}
                      >
                        Request Clarification
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void acknowledgeKraAssignment(selectedCycleId)}
                      >
                        Acknowledge KRAs
                      </Button>
                    </>
                  )}
                {myRecord && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#F7F9FB] border border-[#DDE3EA] text-[#111312]">
                    Appraisal: {myRecord.status.replace(/_/g, " ")}
                  </span>
                )}
              </div>
            </div>

            {myAssignment?.clarificationNote && (
              <div className="mb-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                Clarification Note Sent: "{myAssignment.clarificationNote}"
              </div>
            )}

            {myKras.length === 0 ? (
              <p className="text-xs text-[#697586] py-4">No KRAs assigned yet for this cycle.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {myKras.map((k) => (
                  <div key={k.id} className="p-3 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB]">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-[#111312]">{k.kraTitle}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#A3E635]/30 text-[#111312]">
                        {k.weightage}%
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4B5D6B]">{k.kpiDescription}</p>
                    <p className="text-[11px] font-semibold text-[#111312] mt-2">
                      Target: {k.targetMetric}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Employee Privacy Rule: Only show final report if PUBLISHED */}
          {myRecord?.status === "PUBLISHED" && myRecord.finalDecision ? (
            <div className="bg-white p-4 rounded-2xl border border-emerald-300 shadow-xs">
              <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm mb-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>My Final Published Appraisal</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[#697586]">Final Rating</div>
                  <div className="text-xl font-bold text-[#111312]">
                    {myRecord.finalDecision.finalRating} / 5 ({getRatingLabel(myRecord.finalDecision.finalRating)})
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FB] border border-[#DDE3EA] sm:col-span-2">
                  <div className="text-[#697586] mb-1">Management Comments</div>
                  <div className="font-medium text-[#111312]">{myRecord.finalDecision.finalComments}</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Lock className="w-4 h-4 text-[#697586] shrink-0" />
                <div>
                  <div className="text-xs font-bold text-[#111312]">
                    {activeCycle?.status === "ACTIVE" ? "Appraisal Cycle Active" : "No Active Appraisal"}
                  </div>
                  <div className="text-[11px] text-[#697586]">
                    Intermediate manager, HR, and management ratings remain confidential until final publication.
                  </div>
                </div>
              </div>
              {myRecord && activeCycle?.status === "ACTIVE" && (
                <Link
                  to={`/performance/self-assessment?recordId=${myRecord.id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#111312] text-white hover:bg-[#1F8476] transition-colors shrink-0"
                >
                  {myRecord.status === "SELF_ASSESSMENT_PENDING"
                    ? "Open Self-Assessment Form"
                    : "View Submitted Self-Assessment"}
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* TEAM APPRAISALS TAB (Manager / Admin) */}
      {portalTab === "MANAGER" && (isManager || isAdmin) && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#111312]">Team KRA Assignment &amp; Reviews</h3>
              <p className="text-xs text-[#697586]">
                Assign KRAs to direct reports and complete pending Level 1..N manager reviews.
              </p>
            </div>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => openAssignModal()}
            >
              Assign KRA / KPI
            </Button>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA]">
            <h4 className="text-xs font-bold text-[#111312] mb-3">
              Pending Manager Reviews ({teamPendingRecords.length})
            </h4>
            {teamPendingRecords.length === 0 ? (
              <p className="text-xs text-[#697586]">No pending manager reviews in your reporting chain.</p>
            ) : (
              <div className="space-y-2.5">
                {teamPendingRecords.map((rec) => {
                  const activeStep = rec.workflowSteps.find((s) => s.status === "ACTIVE");
                  return (
                    <div
                      key={rec.id}
                      className="p-3 rounded-xl border border-[#DDE3EA] flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#111312]">
                          {rec.employeeName} — {rec.designationTitle}
                        </div>
                        <div className="text-[11px] text-[#697586]">
                          Stage: {activeStep?.levelLabel} • Prior Assessments: {rec.assessments.length}
                        </div>
                      </div>
                      <Link
                        to={`/performance/manager-review?recordId=${rec.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#111312] text-white hover:bg-[#1F8476] transition-colors"
                      >
                        Review &amp; Rate
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HR & CYCLES TAB (Admin only) */}
      {portalTab === "HR" && isAdmin && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#111312]">Appraisal Cycle Configuration</h3>
              <p className="text-xs text-[#697586]">Create, activate, pause, or close appraisal cycles.</p>
            </div>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setIsCycleModalOpen(true)}
            >
              New Appraisal Cycle
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {appraisalCycles.map((c) => (
              <div key={c.id} className="bg-white p-4 rounded-2xl border border-[#DDE3EA] flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#111312]">{c.name}</div>
                  <div className="text-[11px] text-[#697586]">
                    {c.assessmentStartDate} → {c.assessmentEndDate}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F7F9FB] border border-[#DDE3EA]">
                    {c.status}
                  </span>
                  {c.status !== "ACTIVE" && (
                    <Button size="sm" variant="secondary" onClick={() => void updateCycleStatus(c.id, "ACTIVE")}>
                      Activate
                    </Button>
                  )}
                  {c.status === "ACTIVE" && (
                    <Button size="sm" variant="secondary" onClick={() => void updateCycleStatus(c.id, "CLOSED")}>
                      Close
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Pending HR Evaluations */}
          <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA]">
            <h4 className="text-xs font-bold text-[#111312] mb-3">
              Pending HR Evaluations ({hrPendingRecords.length})
            </h4>
            {hrPendingRecords.length === 0 ? (
              <p className="text-xs text-[#697586]">No appraisals awaiting HR evaluation.</p>
            ) : (
              <div className="space-y-2">
                {hrPendingRecords.map((rec) => (
                  <div key={rec.id} className="p-3 rounded-xl border border-[#DDE3EA] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#111312]">{rec.employeeName}</div>
                      <div className="text-[11px] text-[#697586]">{rec.designationTitle}</div>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setActiveRecord(rec);
                        setReviewRating(4);
                        setHrObs("");
                      }}
                    >
                      Complete HR Evaluation
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Approved & Ready to Publish */}
          {approvedUnpublished.length > 0 && (
            <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA]">
              <h4 className="text-xs font-bold text-[#111312] mb-3">
                Approved by Management — Ready to Publish ({approvedUnpublished.length})
              </h4>
              <div className="space-y-2">
                {approvedUnpublished.map((rec) => (
                  <div key={rec.id} className="p-3 rounded-xl border border-[#DDE3EA] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#111312]">
                        {rec.employeeName} — Final Rating: {rec.finalDecision?.finalRating}/5
                      </div>
                      <div className="text-[11px] text-[#697586]">{rec.finalDecision?.finalComments}</div>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => publishAppraisal(rec.id, user?.name || "HR Admin")}
                    >
                      Publish to Employee
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cycle Records & Authorized Reopen */}
          {cycleRecords.length > 0 && (
            <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA]">
              <h4 className="text-xs font-bold text-[#111312] mb-3">
                All Cycle Records ({cycleRecords.length})
              </h4>
              <div className="space-y-2">
                {cycleRecords.map((rec) => (
                  <div key={rec.id} className="p-2.5 rounded-xl border border-[#DDE3EA] flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-[#111312]">{rec.employeeName}</span>
                      <span className="text-[#697586] ml-2">({rec.status.replace(/_/g, " ")})</span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<RotateCcw className="w-3 h-3" />}
                      onClick={() => {
                        setReopenTarget(rec);
                        setReopenReason("");
                        setReopenStepOrder(1);
                      }}
                    >
                      Reopen
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MANAGEMENT REVIEW TAB (Super Admin only) */}
      {portalTab === "MANAGEMENT" && isSuperAdmin && (
        <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA]">
          <h3 className="text-sm font-bold text-[#111312] mb-1">
            Pending Final Management Reviews ({managementPendingRecords.length})
          </h3>
          <p className="text-xs text-[#697586] mb-3">
            Review all prior ratings, compare against the reference average, and enter Management's final rating.
          </p>
          {managementPendingRecords.length === 0 ? (
            <p className="text-xs text-[#697586]">No appraisals awaiting final management approval.</p>
          ) : (
            <div className="space-y-2.5">
              {managementPendingRecords.map((rec) => {
                const refAvg = computeReferenceAverage(rec.assessments, rec.hrEvaluation);
                return (
                  <div key={rec.id} className="p-3 rounded-xl border border-[#DDE3EA] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#111312]">
                        {rec.employeeName} — {rec.designationTitle}
                      </div>
                      <div className="text-[11px] text-[#697586]">
                        Reference Average: {refAvg} / 5 • Assessments: {rec.assessments.length} + HR
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setActiveRecord(rec);
                        setFinalRating(refAvg || 4);
                        setReviewComments("");
                      }}
                    >
                      Final Review &amp; Approve
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create Cycle Modal */}
      <Modal isOpen={isCycleModalOpen} onClose={() => setIsCycleModalOpen(false)} title="Create Appraisal Cycle">
        <div className="space-y-3">
          <Input label="Cycle Name" value={cycleName} onChange={(e) => setCycleName(e.target.value)} placeholder="e.g. Annual Appraisal 2026-27" />
          <Input label="Description" value={cycleDesc} onChange={(e) => setCycleDesc(e.target.value)} placeholder="Assessment period & scope" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start Date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <Input label="End Date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setIsCycleModalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (!cycleName.trim()) return;
                createAppraisalCycle({
                  name: cycleName.trim(),
                  description: cycleDesc.trim() || "Configurable appraisal cycle",
                  assessmentStartDate: startDate,
                  assessmentEndDate: endDate,
                  selfAssessmentOpenDate: startDate,
                  selfAssessmentCloseDate: endDate,
                  managerReviewDeadline: endDate,
                  hrReviewDeadline: endDate,
                  managementApprovalDeadline: endDate,
                  eligibleDepartmentIds: [],
                  eligibleBranchIds: [],
                  status: "ACTIVE",
                });
                setCycleName("");
                setCycleDesc("");
                setIsCycleModalOpen(false);
              }}
            >
              Create &amp; Activate
            </Button>
          </div>
        </div>
      </Modal>

      {/* KRA Assignment & Versioning Modal */}
      {selectedCycleId && (
        <KraAssignmentModal
          isOpen={isKraModalOpen}
          onClose={() => setIsKraModalOpen(false)}
          cycleId={selectedCycleId}
          initialEmployeeId={kraModalEmpId}
          selectableEmployees={
            isAdmin
              ? scopedEmployees
              : scopedEmployees.filter(
                  (e) =>
                    e.id !== currentEmployee?.id &&
                    e.employeeCode !== currentEmployee?.employeeCode
                )
          }
          assignedByEmployeeId={currentEmployee?.id || user?.employeeId || "HR"}
        />
      )}

      {/* Employee Clarification Modal */}
      <Modal
        isOpen={isClarifyModalOpen}
        onClose={() => setIsClarifyModalOpen(false)}
        title="Request KRA Clarification"
      >
        <div className="space-y-3">
          <Input
            label="Clarification Note for Reporting Manager / HR"
            value={clarifyNote}
            onChange={(e) => setClarifyNote(e.target.value)}
            placeholder="Describe which target or weightage needs clarification..."
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setIsClarifyModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                if (!clarifyNote.trim()) return;
                const ok = await clarifyKraAssignment(selectedCycleId, clarifyNote.trim());
                if (ok) {
                  setClarifyNote("");
                  setIsClarifyModalOpen(false);
                }
              }}
            >
              Send Request
            </Button>
          </div>
        </div>
      </Modal>

      {/* Authorized Reopen Modal */}
      <Modal
        isOpen={Boolean(reopenTarget)}
        onClose={() => setReopenTarget(null)}
        title={reopenTarget ? `Reopen Appraisal — ${reopenTarget.employeeName}` : "Reopen Appraisal"}
      >
        {reopenTarget && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">Reopen Step</label>
              <select
                value={reopenStepOrder}
                onChange={(e) => setReopenStepOrder(Number(e.target.value))}
                className="w-full h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-white"
              >
                {reopenTarget.workflowSteps.map((s) => (
                  <option key={s.stepOrder} value={s.stepOrder}>
                    Step {s.stepOrder}: {s.levelLabel}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Authorized Reason (Required for Audit Log)"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Employee requested target correction before manager review"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setReopenTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={reopenReason.trim().length < 5}
                onClick={async () => {
                  const ok = await reopenSelfAssessment(
                    reopenTarget.id,
                    user?.name || "HR Admin",
                    reopenReason.trim(),
                    reopenStepOrder
                  );
                  if (ok) setReopenTarget(null);
                }}
              >
                Confirm Reopen
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Assessment / HR / Management Review Modal */}
      <Modal
        isOpen={Boolean(activeRecord)}
        onClose={() => setActiveRecord(null)}
        title={activeRecord ? `Appraisal Review — ${activeRecord.employeeName}` : "Appraisal Review"}
      >
        {activeRecord && (
          <div className="space-y-4">
            {activeRecord.assessments.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#111312]">Submitted Assessments</div>
                {activeRecord.assessments.map((a) => (
                  <div key={a.id} className="p-2.5 rounded-lg bg-[#F7F9FB] border border-[#DDE3EA] text-xs">
                    <div className="flex justify-between font-bold">
                      <span>{a.levelLabel} ({a.reviewerName})</span>
                      <span>{a.overallRating} / 5 ({getRatingLabel(a.overallRating)})</span>
                    </div>
                    <div className="text-[#4B5D6B] mt-1">{a.comments}</div>
                  </div>
                ))}
              </div>
            )}

            {activeRecord.meetingDetails?.report && (
              <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs space-y-1">
                <div className="flex justify-between font-bold text-emerald-900">
                  <span>Discussion Meeting Report</span>
                  <span>
                    {activeRecord.meetingDetails.report.source === "TEAMS_TRANSCRIPT"
                      ? "Teams Transcript"
                      : "Manual Report"}
                  </span>
                </div>
                {activeRecord.meetingDetails.report.fileName && (
                  <div className="text-indigo-700 font-medium">
                    File: {activeRecord.meetingDetails.report.fileName}
                  </div>
                )}
                <div className="text-[#4B5D6B] whitespace-pre-wrap">
                  {activeRecord.meetingDetails.report.notesOrTranscript}
                </div>
              </div>
            )}

            {activeRecord.status === "HR_REVIEW_PENDING" ? (
              <div className="space-y-3">
                {(() => {
                  const stats = getEmployeeAttendanceStats(activeRecord.employeeId);
                  return (
                    <div className="grid grid-cols-4 gap-2 p-2.5 rounded-lg bg-[#F7F9FB] border border-[#DDE3EA] text-[11px]">
                      <div><span className="text-[#697586]">Attendance:</span> <strong>{stats.pct}%</strong></div>
                      <div><span className="text-[#697586]">Late:</span> <strong>{stats.late}</strong></div>
                      <div><span className="text-[#697586]">Absent:</span> <strong>{stats.absent}</strong></div>
                      <div><span className="text-[#697586]">Leaves:</span> <strong>{stats.leaves}d</strong></div>
                    </div>
                  );
                })()}
                <Input label="HR Rating (1-5)" type="number" min={1} max={5} step={0.1} value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))} />
                <Input label="Disciplinary / Policy Notes" value={hrDisciplinary} onChange={(e) => setHrDisciplinary(e.target.value)} />
                <Input label="HR Observations" value={hrObs} onChange={(e) => setHrObs(e.target.value)} placeholder="Independent HR remarks..." />
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setActiveRecord(null)}>Cancel</Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const stats = getEmployeeAttendanceStats(activeRecord.employeeId);
                      submitHrEvaluation(activeRecord.id, {
                        appraisalRecordId: activeRecord.id,
                        attendancePercent: stats.pct,
                        lateArrivals: stats.late,
                        unauthorisedAbsences: stats.absent,
                        leaveUtilisationDays: stats.leaves,
                        disciplinaryRecords: hrDisciplinary,
                        policyViolations: "None",
                        hrRating: reviewRating,
                        hrObservations: hrObs || "Verified attendance and compliance.",
                        evaluatedBy: user?.name || "HR Admin",
                      });
                      setActiveRecord(null);
                    }}
                  >
                    Submit HR Evaluation
                  </Button>
                </div>
              </div>
            ) : activeRecord.status === "MANAGEMENT_REVIEW_PENDING" ? (
              <div className="space-y-3">
                {activeRecord.hrEvaluation && (
                  <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs">
                    <div className="font-bold">HR Evaluation: {activeRecord.hrEvaluation.hrRating} / 5</div>
                    <div className="text-[#4B5D6B]">{activeRecord.hrEvaluation.hrObservations}</div>
                  </div>
                )}
                <div className="text-xs font-semibold text-[#697586] space-y-1">
                  <div>
                    Reference Average (for comparison only):{" "}
                    <strong className="text-[#111312]">
                      {computeReferenceAverage(activeRecord.assessments, activeRecord.hrEvaluation)} / 5
                    </strong>
                  </div>
                  {(() => {
                    const ratings = activeRecord.assessments.map((a) => a.overallRating);
                    if (activeRecord.hrEvaluation) ratings.push(activeRecord.hrEvaluation.hrRating);
                    if (debouncedFinalRating >= 1 && debouncedFinalRating <= 5) {
                      ratings.push(debouncedFinalRating);
                    }
                    const newAvg =
                      ratings.length > 0
                        ? (ratings.reduce((sum, r) => sum + r, 0) / ratings.length).toFixed(2)
                        : "0.00";
                    return (
                      <div>
                        New Average (with Management Rating):{" "}
                        <strong className="text-[#16A34A]">{newAvg} / 5</strong>
                      </div>
                    );
                  })()}
                </div>
                <Input label="Final Management Rating (1-5)" type="number" min={1} max={5} step={0.1} value={finalRating} onChange={(e) => setFinalRating(Number(e.target.value))} />
                <Input label="Increment Recommendation" value={incrementRec} onChange={(e) => setIncrementRec(e.target.value)} />
                <Input label="Promotion Recommendation" value={promoRec} onChange={(e) => setPromoRec(e.target.value)} />
                <Input label="Final Comments" value={reviewComments} onChange={(e) => setReviewComments(e.target.value)} placeholder="Management decision & observations" />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      submitFinalDecision(activeRecord.id, {
                        appraisalRecordId: activeRecord.id,
                        finalRating,
                        referenceAverage: computeReferenceAverage(activeRecord.assessments, activeRecord.hrEvaluation),
                        decision: "RETURNED",
                        finalComments: reviewComments || "Returned for clarification.",
                        decidedBy: user?.name || "Management",
                      });
                      setActiveRecord(null);
                    }}
                  >
                    Return
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      submitFinalDecision(activeRecord.id, {
                        appraisalRecordId: activeRecord.id,
                        finalRating,
                        referenceAverage: computeReferenceAverage(activeRecord.assessments, activeRecord.hrEvaluation),
                        decision: "APPROVED",
                        finalComments: reviewComments || "Approved by Management.",
                        incrementRecommendation: incrementRec,
                        promotionRecommendation: promoRec,
                        decidedBy: user?.name || "Management",
                      });
                      setActiveRecord(null);
                    }}
                  >
                    Approve Final Rating
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <Input label="Overall Rating (1-5)" type="number" min={1} max={5} step={0.1} value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))} />
                <Input label="Comments" value={reviewComments} onChange={(e) => setReviewComments(e.target.value)} placeholder="Enter assessment feedback..." />
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setActiveRecord(null)}>Cancel</Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const activeStep = activeRecord.workflowSteps.find((s) => s.status === "ACTIVE");
                      if (!activeStep) return;
                      submitAppraisalStep(activeRecord.id, {
                        appraisalRecordId: activeRecord.id,
                        stepOrder: activeStep.stepOrder,
                        stageRole: activeStep.stageRole,
                        levelLabel: activeStep.levelLabel,
                        reviewerEmployeeId: currentEmployee?.id,
                        reviewerName: user?.name || activeStep.reviewerName,
                        overallRating: reviewRating,
                        kraRatings: [],
                        comments: reviewComments || "Submitted assessment.",
                      });
                      setActiveRecord(null);
                    }}
                  >
                    Submit Assessment
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
