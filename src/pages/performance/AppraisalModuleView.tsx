import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  Lock,
  Plus,
  ShieldCheck,
  Star,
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

type PortalTab = "EMPLOYEE" | "MANAGER" | "HR" | "MANAGEMENT";

export function AppraisalModuleView() {
  const {
    employees,
    departments,
    appraisalCycles,
    kraAssignments,
    employeeAppraisals,
    attendance: attendanceRecords,
    leaveRequests,
    createAppraisalCycle,
    updateCycleStatus,
    assignEmployeeKra,
    submitAppraisalStep,
    submitHrEvaluation,
    submitFinalDecision,
    publishAppraisal,
  } = useHrms();
  const { user } = useAuth();

  const role = user?.role || "EMPLOYEE";
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const isManager = role === "MANAGER";

  const currentEmployee =
    employees.find(
      (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
    ) || employees[0];

  const [portalTab, setPortalTab] = useState<PortalTab>(
    isAdmin ? "HR" : isManager ? "MANAGER" : "EMPLOYEE"
  );
  const [selectedCycleId, setSelectedCycleId] = useState<string>(
    appraisalCycles[0]?.id || "cycle-2026-h2"
  );

  // Modals
  const [isCycleModalOpen, setIsCycleModalOpen] = useState(false);
  const [cycleName, setCycleName] = useState("");
  const [cycleDesc, setCycleDesc] = useState("");
  const [startDate, setStartDate] = useState("2026-07-01");
  const [endDate, setEndDate] = useState("2026-12-31");

  const [isKraModalOpen, setIsKraModalOpen] = useState(false);
  const [kraEmpId, setKraEmpId] = useState(employees[1]?.id || employees[0]?.id || "");
  const [kraTitle, setKraTitle] = useState("");
  const [kraKpi, setKraKpi] = useState("");
  const [kraTarget, setKraTarget] = useState("");
  const [kraWeight, setKraWeight] = useState(25);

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
    () => cycleRecords.find((r) => r.employeeId === currentEmployee?.id),
    [cycleRecords, currentEmployee]
  );

  const myKras = useMemo(
    () =>
      kraAssignments.find(
        (k) => k.employeeId === currentEmployee?.id && k.cycleId === selectedCycleId
      )?.items || [],
    [kraAssignments, currentEmployee, selectedCycleId]
  );

  const teamPendingRecords = useMemo(
    () =>
      cycleRecords.filter((rec) =>
        rec.workflowSteps.some(
          (s) =>
            s.stageRole === "MANAGER" &&
            s.status === "ACTIVE" &&
            (isAdmin || s.reviewerEmployeeId === currentEmployee?.id)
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
    const pct = recs.length > 0 ? Math.round((present / recs.length) * 100) : 96;
    const leaves = (leaveRequests || [])
      .filter((l) => l.employeeId === empId && l.status === "APPROVED")
      .reduce((sum, l) => sum + l.days, 0);
    return { pct, late, absent, leaves };
  };

  return (
    <div className="space-y-4">
      {/* Top Portal Switcher & Cycle Selector */}
      <div className="bg-white p-3.5 rounded-2xl border border-[#DDE3EA] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] gap-1 overflow-x-auto">
          {[
            { id: "EMPLOYEE" as PortalTab, label: "Employee Portal", icon: UserCheck },
            { id: "MANAGER" as PortalTab, label: "Manager Portal", icon: Users },
            ...(isAdmin
              ? [
                  { id: "HR" as PortalTab, label: "HR Portal", icon: ShieldCheck },
                  { id: "MANAGEMENT" as PortalTab, label: "Management Portal", icon: Award },
                ]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = portalTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setPortalTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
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

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#697586]" />
          <select
            value={selectedCycleId}
            onChange={(e) => setSelectedCycleId(e.target.value)}
            className="h-9 px-3 text-xs font-semibold bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg text-[#111312]"
          >
            {appraisalCycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.status})
              </option>
            ))}
          </select>
          {isAdmin && (
            <Button size="sm" variant="secondary" leftIcon={<Download className="w-3.5 h-3.5" />} onClick={handleExportCsv}>
              Export CSV
            </Button>
          )}
        </div>
      </div>

      {/* EMPLOYEE PORTAL */}
      {portalTab === "EMPLOYEE" && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA]">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-[#111312]">My Assigned KRAs & KPIs</h3>
                <p className="text-xs text-[#697586]">Assigned by your Reporting Manager for this cycle.</p>
              </div>
              {myRecord && (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#F7F9FB] border border-[#DDE3EA] text-[#111312]">
                  Status: {myRecord.status.replace(/_/g, " ")}
                </span>
              )}
            </div>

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
                    <p className="text-[11px] font-semibold text-[#111312] mt-2">Target: {k.targetMetric}</p>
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
            <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Lock className="w-4 h-4 text-[#697586]" />
                <div>
                  <div className="text-xs font-bold text-[#111312]">Appraisal In Progress</div>
                  <div className="text-[11px] text-[#697586]">
                    Intermediate manager, HR, and management ratings remain confidential until final publication.
                  </div>
                </div>
              </div>
              {myRecord && (
                <a
                  href={`/performance/self-assessment?recordId=${myRecord.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#111312] text-white hover:bg-[#1F8476] transition-colors shrink-0"
                >
                  {myRecord.status === "SELF_ASSESSMENT_PENDING"
                    ? "Open Self-Assessment Form"
                    : "View Submitted Self-Assessment"}
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* MANAGER PORTAL */}
      {portalTab === "MANAGER" && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#111312]">Team KRA Assignment & Reviews</h3>
              <p className="text-xs text-[#697586]">
                Assign KRAs to direct reports and complete pending Level 1..N manager reviews.
              </p>
            </div>
            <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setIsKraModalOpen(true)}>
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

      {/* HR PORTAL */}
      {portalTab === "HR" && isAdmin && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#111312]">Appraisal Cycle Configuration</h3>
              <p className="text-xs text-[#697586]">Create, activate, pause, or close appraisal cycles.</p>
            </div>
            <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setIsCycleModalOpen(true)}>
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
                    <Button size="sm" variant="secondary" onClick={() => updateCycleStatus(c.id, "ACTIVE")}>
                      Activate
                    </Button>
                  )}
                  {c.status === "ACTIVE" && (
                    <Button size="sm" variant="secondary" onClick={() => updateCycleStatus(c.id, "CLOSED")}>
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
        </div>
      )}

      {/* MANAGEMENT PORTAL */}
      {portalTab === "MANAGEMENT" && isAdmin && (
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
                      Final Review & Approve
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
              Create & Activate
            </Button>
          </div>
        </div>
      </Modal>

      {/* Assign KRA Modal */}
      <Modal isOpen={isKraModalOpen} onClose={() => setIsKraModalOpen(false)} title="Assign KRA / KPI">
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#111312] mb-1">Employee</label>
            <select
              value={kraEmpId}
              onChange={(e) => setKraEmpId(e.target.value)}
              className="w-full h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.firstName} {e.lastName} ({e.employeeCode})
                </option>
              ))}
            </select>
          </div>
          <Input label="KRA Title" value={kraTitle} onChange={(e) => setKraTitle(e.target.value)} placeholder="e.g. API Performance & Uptime" />
          <Input label="KPI Description" value={kraKpi} onChange={(e) => setKraKpi(e.target.value)} placeholder="Measurable outcome" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Target Metric" value={kraTarget} onChange={(e) => setKraTarget(e.target.value)} placeholder="e.g. 99.95% uptime" />
            <Input label="Weightage (%)" type="number" value={kraWeight} onChange={(e) => setKraWeight(Number(e.target.value))} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setIsKraModalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (!kraTitle.trim()) return;
                assignEmployeeKra(kraEmpId, selectedCycleId, {
                  kraTitle: kraTitle.trim(),
                  kpiDescription: kraKpi.trim(),
                  targetMetric: kraTarget.trim(),
                  weightage: kraWeight,
                  assignedByEmployeeId: currentEmployee?.id || "EMP-1001",
                });
                setKraTitle("");
                setKraKpi("");
                setKraTarget("");
                setIsKraModalOpen(false);
              }}
            >
              Assign KRA
            </Button>
          </div>
        </div>
      </Modal>

      {/* Assessment / HR / Management Review Modal */}
      <Modal
        isOpen={Boolean(activeRecord)}
        onClose={() => setActiveRecord(null)}
        title={activeRecord ? `Appraisal Review — ${activeRecord.employeeName}` : "Appraisal Review"}
      >
        {activeRecord && (
          <div className="space-y-4">
            {/* Prior Assessments */}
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

            {/* Discussion Meeting Report (for HR / Management visibility) */}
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

            {/* HR Evaluation View or Form */}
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

