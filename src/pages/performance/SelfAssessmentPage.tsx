import React from "react";
import { useSearchParams, Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { SelfAssessmentForm } from "./SelfAssessmentForm";

export function SelfAssessmentPage() {
  const [searchParams] = useSearchParams();
  const recordId = searchParams.get("recordId");
  const {
    employees,
    departments,
    appraisalCycles,
    employeeAppraisals,
    saveSelfAssessmentDraft,
    submitAppraisalStep,
  } = useHrms();
  const { user } = useAuth();

  const currentEmployee =
    employees.find(
      (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
    ) || employees[0];

  const record =
    employeeAppraisals.find((r) => r.id === recordId) ||
    employeeAppraisals.find((r) => r.employeeId === currentEmployee?.id);

  if (!record) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4 text-center space-y-4">
        <p className="text-sm text-slate-600">
          No appraisal record found for this cycle.
        </p>
        <Link
          to="/performance"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Performance
        </Link>
      </div>
    );
  }

  const emp =
    employees.find((e) => e.id === record.employeeId) || currentEmployee;
  const mgr = employees.find(
    (e) => e.id === emp?.managerId || e.employeeCode === emp?.managerId
  );

  return (
    <div className="max-w-4xl mx-auto py-6 px-4 space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to="/performance"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Performance &amp; Appraisals
        </Link>
      </div>

      <SelfAssessmentForm
        header={{
          appraisalPeriod:
            appraisalCycles.find((c) => c.id === record.cycleId)?.name ||
            record.cycleId,
          employeeName: `${emp?.firstName || ""} ${emp?.lastName || ""}`.trim(),
          employeeId: emp?.employeeCode || emp?.id || "",
          department:
            departments.find((d) => d.id === emp?.departmentId)?.name ||
            emp?.departmentId ||
            "—",
          designation: emp?.designationTitle || record.designationTitle || "—",
          reportingManager: mgr ? `${mgr.firstName} ${mgr.lastName}` : "—",
        }}
        initialData={
          record.assessments.find((a) => a.stageRole === "EMPLOYEE")
            ?.selfAssessmentData || record.selfAssessmentDraft
        }
        readOnly={record.status !== "SELF_ASSESSMENT_PENDING"}
        onSaveDraft={(data) => saveSelfAssessmentDraft(record.id, data)}
        onSubmit={(data) =>
          submitAppraisalStep(record.id, {
            appraisalRecordId: record.id,
            stepOrder: 1,
            stageRole: "EMPLOYEE",
            levelLabel: "Self-Assessment",
            reviewerEmployeeId: emp?.id,
            reviewerName: `${emp?.firstName || ""} ${emp?.lastName || ""}`.trim(),
            overallRating: data.q1OverallPerformance,
            kraRatings: [],
            comments: data.q5MajorAchievements,
            selfAssessmentData: data,
          })
        }
      />
    </div>
  );
}

