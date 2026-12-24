import React, { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Award, CheckCircle2, Clock, Users } from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { KpiCard } from "../../components/ui/KpiCard";
import { AppraisalModuleView } from "./AppraisalModuleView";
import { CtcIncrementTab } from "./CtcIncrementTab";

export function PerformancePage() {
  const { employeeAppraisals, appraisalCycles, employees } = useHrms();
  const { user } = useAuth();
  const isAdminOrHr = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";
  const [searchParams, setSearchParams] = useSearchParams();
  const perfTab: "APPRAISALS" | "INCREMENTS" =
    searchParams.get("tab") === "increment" ? "INCREMENTS" : "APPRAISALS";
  const setPerfTab = (tab: "APPRAISALS" | "INCREMENTS") => {
    const next = new URLSearchParams(searchParams);
    if (tab === "INCREMENTS") {
      next.set("tab", "increment");
    } else {
      next.delete("tab");
    }
    setSearchParams(next, { replace: true });
  };

  const role = user?.role || "EMPLOYEE";
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const isManager = role === "MANAGER";

  const currentEmployee = useMemo(() => {
    if (!user) return null;
    return (
      employees.find(
        (e) => e.id === user.employeeId || e.employeeCode === user.employeeId
      ) || null
    );
  }, [employees, user]);

  const activeCycle = useMemo(
    () => appraisalCycles.find((c) => c.status === "ACTIVE") || appraisalCycles[0],
    [appraisalCycles]
  );

  const cycleRecords = useMemo(() => {
    if (!activeCycle) return employeeAppraisals;
    return employeeAppraisals.filter((r) => r.cycleId === activeCycle.id);
  }, [employeeAppraisals, activeCycle]);

  const myRecord = useMemo(() => {
    if (!currentEmployee) return null;
    return (
      cycleRecords.find(
        (r) =>
          r.employeeId === currentEmployee.id ||
          r.employeeId === currentEmployee.employeeCode
      ) || null
    );
  }, [cycleRecords, currentEmployee]);

  const managerPendingCount = useMemo(() => {
    if (!currentEmployee) return 0;
    return cycleRecords.filter((rec) =>
      rec.workflowSteps.some(
        (s) =>
          s.stageRole === "MANAGER" &&
          s.status === "ACTIVE" &&
          s.reviewerEmployeeId === currentEmployee.id
      )
    ).length;
  }, [cycleRecords, currentEmployee]);

  const completedCount = useMemo(
    () =>
      cycleRecords.filter(
        (r) => r.status === "APPROVED" || r.status === "PUBLISHED"
      ).length,
    [cycleRecords]
  );

  if (role === "EMPLOYEE" || role === "MANAGER") {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white rounded-3xl border border-[#DDE3EA] shadow-[0_4px_24px_rgba(3,45,66,0.05)] p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#E9F5F3] text-[#1F8476] flex items-center justify-center">
            <Award className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#FEF7E0] text-[#9A6700] border border-[#FEEFC3]">
              Coming Soon
            </span>
            <h1 className="text-xl font-bold text-[#1B2430]">
              My Goals &amp; Reviews
            </h1>
            <p className="text-xs text-[#697586] leading-relaxed max-w-sm mx-auto">
              Under development. Goals, KRAs, and reviews will be available here soon.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const pendingActionCount = useMemo(
    () =>
      cycleRecords.filter(
        (r) => r.status !== "APPROVED" && r.status !== "PUBLISHED"
      ).length,
    [cycleRecords]
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight whitespace-nowrap">
            Performance &amp; Appraisals
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5 truncate hidden sm:block">
            {isAdmin
              ? "Manage appraisal cycles, KRA assignments, HR evaluations, and final management sign-offs."
              : isManager
              ? "Assign KRAs to direct reports and complete multi-level performance evaluations."
              : "Review your assigned KRAs, submit self-assessments, and view published appraisals."}
          </p>
        </div>

        {activeCycle && (
          <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold bg-[#F7F9FB] border border-[#DDE3EA] text-[#111312] shrink-0">
            Cycle: {activeCycle.name}
          </span>
        )}
      </div>

      {isAdmin ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard
            label="Total Appraisals"
            value={cycleRecords.length}
            trend={{ value: `${cycleRecords.length}`, label: activeCycle?.name || "Current cycle", isPositive: true }}
            icon={<Users className="w-5 h-5 text-[#1B2430]" />}
            accentColor="neutral"
          />
          <KpiCard
            label="In Progress"
            value={pendingActionCount}
            trend={{ value: `${pendingActionCount}`, label: "awaiting review", isPositive: pendingActionCount === 0 }}
            icon={<Clock className="w-5 h-5 text-[#E69F00]" />}
            accentColor="amber"
          />
          <KpiCard
            label="Approved / Published"
            value={completedCount}
            trend={{ value: `${completedCount}`, label: "completed", isPositive: true }}
            icon={<CheckCircle2 className="w-5 h-5 text-[#188038]" />}
            accentColor="emerald"
          />
        </div>
      ) : isManager ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <KpiCard
            label="Pending Manager Reviews"
            value={managerPendingCount}
            trend={managerPendingCount > 0 ? { value: "Action Required", label: "direct reports", isPositive: false } : undefined}
            icon={<Clock className="w-5 h-5 text-[#E69F00]" />}
            accentColor="amber"
          />
          <KpiCard
            label="My Appraisal Status"
            value={myRecord ? myRecord.status.replace(/_/g, " ") : "Not Started"}
            icon={<Award className="w-5 h-5 text-[#111312]" />}
            accentColor="indigo"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <KpiCard
            label="My Appraisal Status"
            value={myRecord ? myRecord.status.replace(/_/g, " ") : "Not Started"}
            icon={<Clock className="w-5 h-5 text-[#111312]" />}
            accentColor="indigo"
          />
          <KpiCard
            label="Final Rating"
            value={
              myRecord?.status === "PUBLISHED" && myRecord.finalDecision
                ? `${myRecord.finalDecision.finalRating} / 5.0`
                : "Pending Publication"
            }
            icon={<Award className="w-5 h-5 text-[#188038]" />}
            accentColor="emerald"
          />
        </div>
      )}

      {isAdminOrHr && (
        <div className="flex items-center gap-2 border-b border-[#DDE3EA] pb-2">
          <button
            type="button"
            onClick={() => setPerfTab("APPRAISALS")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              perfTab === "APPRAISALS"
                ? "bg-[#111312] text-white"
                : "bg-white text-[#4B5D6B] border border-[#DDE3EA] hover:bg-[#F7F9FB]"
            }`}
          >
            Appraisals & OKRs
          </button>
          <button
            type="button"
            onClick={() => setPerfTab("INCREMENTS")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              perfTab === "INCREMENTS"
                ? "bg-[#111312] text-white"
                : "bg-white text-[#4B5D6B] border border-[#DDE3EA] hover:bg-[#F7F9FB]"
            }`}
          >
            Increment & CTC Revision
          </button>
        </div>
      )}

      {perfTab === "INCREMENTS" && isAdminOrHr ? <CtcIncrementTab /> : <AppraisalModuleView />}
    </div>
  );
}
