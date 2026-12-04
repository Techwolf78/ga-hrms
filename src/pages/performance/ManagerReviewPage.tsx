import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Lock,
  Send,
  Upload,
  Video,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { Button } from "../../components/ui/Button";
import { SelfAssessmentForm } from "./SelfAssessmentForm";
import { getRatingLabel } from "../../lib/appraisalEngine";
import { AppraisalMeetingSource } from "../../types/hrms";

const RATING_OPTIONS = [
  { value: 5, label: "5 – Outstanding" },
  { value: 4, label: "4 – Exceeds Expectations" },
  { value: 3, label: "3 – Meets Expectations" },
  { value: 2, label: "2 – Needs Improvement" },
  { value: 1, label: "1 – Unsatisfactory" },
];

export function ManagerReviewPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const recordId = searchParams.get("recordId");

  const {
    employees,
    departments,
    appraisalCycles,
    employeeAppraisals,
    saveMeetingDetails,
    submitAppraisalStep,
  } = useHrms();
  const { user } = useAuth();

  const record = employeeAppraisals.find((r) => r.id === recordId);
  const currentEmployee =
    employees.find(
      (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
    ) || employees[0];

  const [showFullSelf, setShowFullSelf] = useState(false);

  // Meeting state
  const [teamsUrl, setTeamsUrl] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [reportSource, setReportSource] =
    useState<AppraisalMeetingSource>("TEAMS_TRANSCRIPT");
  const [notesOrTranscript, setNotesOrTranscript] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileDataUrl, setFileDataUrl] = useState("");
  const [discussedAt, setDiscussedAt] = useState("");
  const [meetingConfirmed, setMeetingConfirmed] = useState(false);
  const [isSavingMeeting, setIsSavingMeeting] = useState(false);

  // Manager rating state
  const [rating, setRating] = useState(4);
  const [comments, setComments] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!record?.meetingDetails) return;
    setTeamsUrl(record.meetingDetails.teamsMeetingUrl || "");
    setScheduledAt(record.meetingDetails.scheduledAt || "");
    if (record.meetingDetails.report) {
      setReportSource(record.meetingDetails.report.source);
      setNotesOrTranscript(record.meetingDetails.report.notesOrTranscript || "");
      setFileName(record.meetingDetails.report.fileName || "");
      setFileDataUrl(record.meetingDetails.report.fileDataUrl || "");
      setDiscussedAt(record.meetingDetails.report.discussedAt || "");
      setMeetingConfirmed(Boolean(record.meetingDetails.report.confirmed));
    }
  }, [record?.id]);

  if (!record) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4 text-center space-y-4">
        <p className="text-sm text-slate-600">Appraisal record not found.</p>
        <Link
          to="/performance"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Performance
        </Link>
      </div>
    );
  }

  const emp = employees.find((e) => e.id === record.employeeId);
  const mgr = employees.find(
    (e) => e.id === emp?.managerId || e.employeeCode === emp?.managerId
  );
  const cycle = appraisalCycles.find((c) => c.id === record.cycleId);

  const activeStep = record.workflowSteps.find((s) => s.status === "ACTIVE");
  const selfAssessment = record.assessments.find(
    (a) => a.stageRole === "EMPLOYEE"
  );
  const isEmployeeSubmitted = Boolean(selfAssessment);

  const isManagerStage = activeStep?.stageRole === "MANAGER";
  const isLevel1Manager =
    isManagerStage &&
    (activeStep?.levelLabel === "Level 1 Manager" || activeStep?.stepOrder === 2);

  const isReportSaved = Boolean(
    record.meetingDetails?.report?.confirmed &&
      (record.meetingDetails.report.notesOrTranscript?.trim() ||
        record.meetingDetails.report.fileName)
  );

  const canSubmitRating =
    isEmployeeSubmitted &&
    isManagerStage &&
    (!isLevel1Manager || isReportSaved);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (
      file.type.startsWith("text/") ||
      file.name.endsWith(".txt") ||
      file.name.endsWith(".vtt")
    ) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setNotesOrTranscript((prev) => prev || reader.result as string);
        }
      };
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setFileDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveSchedule = async () => {
    setIsSavingMeeting(true);
    await saveMeetingDetails(record.id, {
      meetingStatus: teamsUrl.trim() ? "SCHEDULED" : "NOT_SCHEDULED",
      teamsMeetingUrl: teamsUrl.trim(),
      scheduledAt,
      actorName: user?.name || activeStep?.reviewerName || "Reporting Manager",
    });
    setIsSavingMeeting(false);
  };

  const handleSaveReport = async () => {
    setIsSavingMeeting(true);
    await saveMeetingDetails(record.id, {
      meetingStatus: "REPORT_SUBMITTED",
      teamsMeetingUrl: teamsUrl.trim(),
      scheduledAt,
      completedAt: discussedAt || new Date().toISOString(),
      actorName: user?.name || activeStep?.reviewerName || "Reporting Manager",
      report: {
        source: reportSource,
        notesOrTranscript: notesOrTranscript.trim(),
        fileName: fileName || undefined,
        fileDataUrl: fileDataUrl || undefined,
        discussedAt: discussedAt || new Date().toISOString().slice(0, 16),
        confirmed: meetingConfirmed,
      },
    });
    setIsSavingMeeting(false);
  };

  const handleSubmitRating = async () => {
    if (!activeStep || !canSubmitRating) return;
    setIsSubmitting(true);
    const ok = await submitAppraisalStep(record.id, {
      appraisalRecordId: record.id,
      stepOrder: activeStep.stepOrder,
      stageRole: activeStep.stageRole,
      levelLabel: activeStep.levelLabel,
      reviewerEmployeeId: currentEmployee?.id,
      reviewerName: user?.name || activeStep.reviewerName,
      overallRating: rating,
      kraRatings: [],
      comments: comments.trim() || "Manager evaluation completed.",
    });
    setIsSubmitting(false);
    if (ok) {
      navigate("/performance");
    }
  };

  const teamsComposeUrl = `https://teams.microsoft.com/l/meeting/new?subject=${encodeURIComponent(
    `Appraisal Discussion — ${record.employeeName} (${cycle?.name || record.cycleId})`
  )}${emp?.email ? `&attendees=${encodeURIComponent(emp.email)}` : ""}`;

  return (
    <div className="max-w-4xl mx-auto py-6 px-4 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/performance"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Performance &amp; Appraisals
        </Link>
        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
          {activeStep ? `Active Stage: ${activeStep.levelLabel}` : record.status}
        </span>
      </div>

      {/* Employee Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Manager Appraisal Review — {record.employeeName}
          </h2>
          <p className="text-xs text-slate-500">
            {record.designationTitle} • Cycle: {cycle?.name || record.cycleId}
          </p>
        </div>
        <div className="text-xs text-right">
          <div className="text-slate-500">Workflow Stage</div>
          <div className="font-semibold text-slate-900">
            {activeStep?.levelLabel || record.status}
          </div>
        </div>
      </div>

      {/* 1. Employee Self-Assessment (Read-Only) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              1. Employee Self-Assessment (Read-Only)
            </h3>
            <p className="text-xs text-slate-500">
              {isEmployeeSubmitted
                ? `Submitted on ${new Date(
                    selfAssessment!.submittedAt
                  ).toLocaleString()} — Self Rating: ${
                    selfAssessment!.overallRating
                  }/5 (${getRatingLabel(selfAssessment!.overallRating)})`
                : "Employee has not submitted their self-assessment yet."}
            </p>
          </div>
          {isEmployeeSubmitted && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowFullSelf((v) => !v)}
              className="gap-1.5"
            >
              {showFullSelf ? (
                <>
                  <ChevronUp className="w-4 h-4" /> Hide Full Form
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" /> View Full Self-Assessment
                </>
              )}
            </Button>
          )}
        </div>

        {!isEmployeeSubmitted ? (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <Lock className="w-4 h-4 shrink-0" />
            Manager review is locked until the employee submits their self-assessment.
          </div>
        ) : showFullSelf && selfAssessment?.selfAssessmentData ? (
          <SelfAssessmentForm
            header={{
              appraisalPeriod: cycle?.name || record.cycleId,
              employeeName: record.employeeName,
              employeeId: emp?.employeeCode || emp?.id || record.employeeId,
              department:
                departments.find((d) => d.id === emp?.departmentId)?.name ||
                record.departmentId ||
                "—",
              designation: record.designationTitle,
              reportingManager: mgr
                ? `${mgr.firstName} ${mgr.lastName}`
                : "—",
            }}
            initialData={selfAssessment.selfAssessmentData}
            readOnly
          />
        ) : (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="font-semibold text-slate-900">
              Major Achievements Summary:
            </div>
            <p className="text-slate-600">{selfAssessment?.comments}</p>
          </div>
        )}

        {/* Prior Manager Assessments (for Level 2+ Review) */}
        {record.assessments.filter((a) => a.stageRole === "MANAGER").length >
          0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="text-xs font-bold text-slate-900">
              Prior Manager Evaluations
            </div>
            {record.assessments
              .filter((a) => a.stageRole === "MANAGER")
              .map((a) => (
                <div
                  key={a.id}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      {a.levelLabel} ({a.reviewerName})
                    </span>
                    <span>
                      {a.overallRating} / 5 ({getRatingLabel(a.overallRating)})
                    </span>
                  </div>
                  <p className="text-slate-600 mt-1">{a.comments}</p>
                </div>
              ))}
          </div>
        )}
      </section>

      {/* 2. Employee-Manager Discussion Meeting & Report */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              2. Employee–Manager Discussion &amp; Meeting Report
            </h3>
            <p className="text-xs text-slate-500">
              {isLevel1Manager
                ? "Mandatory for Level 1 Reporting Manager before submitting ratings."
                : "Next-level manager review — no additional meeting required."}
            </p>
          </div>
          {isReportSaved && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" /> Report Attached
            </span>
          )}
        </div>

        {isLevel1Manager ? (
          <div className="space-y-4">
            {/* Teams Meeting Link */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Video className="w-4 h-4 text-indigo-600" /> Microsoft Teams
                  Discussion Meeting
                </div>
                <a
                  href={teamsComposeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Create Teams Meeting <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Teams Meeting Join URL
                  </label>
                  <input
                    type="url"
                    value={teamsUrl}
                    onChange={(e) => setTeamsUrl(e.target.value)}
                    placeholder="https://teams.microsoft.com/l/meetup-join/..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Scheduled Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!isEmployeeSubmitted || isSavingMeeting}
                  onClick={handleSaveSchedule}
                  className="gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" /> Save Meeting Schedule
                </Button>
              </div>
            </div>

            {/* Meeting Report / Transcript */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-900">
                Meeting Report Source <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReportSource("TEAMS_TRANSCRIPT")}
                  className={`text-left px-3 py-2.5 rounded-lg border text-xs font-semibold ${
                    reportSource === "TEAMS_TRANSCRIPT"
                      ? "bg-indigo-50 border-indigo-600 text-indigo-800"
                      : "bg-white border-slate-200 text-slate-700"
                  }`}
                >
                  Method A: Microsoft Teams Transcript
                </button>
                <button
                  type="button"
                  onClick={() => setReportSource("MANUAL_MEETING_REPORT")}
                  className={`text-left px-3 py-2.5 rounded-lg border text-xs font-semibold ${
                    reportSource === "MANUAL_MEETING_REPORT"
                      ? "bg-indigo-50 border-indigo-600 text-indigo-800"
                      : "bg-white border-slate-200 text-slate-700"
                  }`}
                >
                  Method B: Manual Meeting Discussion Report
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Discussion Conducted At
                  </label>
                  <input
                    type="datetime-local"
                    value={discussedAt}
                    onChange={(e) => setDiscussedAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Attach Transcript / Report File (.vtt, .txt, .pdf, .docx)
                  </label>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 text-xs text-slate-700 cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" />
                    <span className="truncate">
                      {fileName || "Choose file..."}
                    </span>
                    <input
                      type="file"
                      accept=".txt,.vtt,.pdf,.doc,.docx"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {reportSource === "TEAMS_TRANSCRIPT"
                    ? "Teams Transcript / Key Excerpts"
                    : "Discussion Summary, Performance Feedback & Agreed Action Items"}{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={notesOrTranscript}
                  onChange={(e) => setNotesOrTranscript(e.target.value)}
                  placeholder="Paste the Teams transcript or write a structured summary of the employee-manager review discussion..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={meetingConfirmed}
                  onChange={(e) => setMeetingConfirmed(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                I confirm that the one-on-one performance discussion took place
                with the employee and this report accurately reflects it.
              </label>

              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={
                    !isEmployeeSubmitted ||
                    isSavingMeeting ||
                    !meetingConfirmed ||
                    (!notesOrTranscript.trim() && !fileName)
                  }
                  onClick={handleSaveReport}
                  className="gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" /> Save Meeting Report &amp;
                  Unlock Rating
                </Button>
              </div>
            </div>
          </div>
        ) : isReportSaved ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
            <div className="flex flex-wrap justify-between gap-2 font-semibold text-slate-900">
              <span>
                Source:{" "}
                {record.meetingDetails?.report?.source === "TEAMS_TRANSCRIPT"
                  ? "Microsoft Teams Transcript"
                  : "Manual Discussion Report"}
              </span>
              {record.meetingDetails?.report?.discussedAt && (
                <span className="text-slate-500">
                  Discussed:{" "}
                  {new Date(
                    record.meetingDetails.report.discussedAt
                  ).toLocaleString()}
                </span>
              )}
            </div>
            {record.meetingDetails?.report?.fileName && (
              <div className="text-indigo-700 font-medium">
                Attachment: {record.meetingDetails.report.fileName}
              </div>
            )}
            <p className="text-slate-700 whitespace-pre-wrap">
              {record.meetingDetails?.report?.notesOrTranscript}
            </p>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            No Level 1 meeting report recorded on this record.
          </p>
        )}
      </section>

      {/* 3. Manager Rating & Submission */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              3. Manager Performance Evaluation &amp; Submission
            </h3>
            <p className="text-xs text-slate-500">
              Provide your final ratings and observations for{" "}
              {activeStep?.levelLabel || "this stage"}.
            </p>
          </div>
          {!canSubmitRating && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
              <Lock className="w-3.5 h-3.5" /> Locked Until Report Saved
            </span>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-900 mb-2">
            Overall Manager Rating (1–5) <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {RATING_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={!canSubmitRating}
                onClick={() => setRating(opt.value)}
                className={`text-left px-3 py-2 rounded-lg border text-xs font-medium ${
                  rating === opt.value
                    ? "bg-indigo-50 border-indigo-600 text-indigo-800"
                    : "bg-white border-slate-200 text-slate-700"
                } ${!canSubmitRating ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-900 mb-1">
            Manager Comments &amp; Observations{" "}
            <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={4}
            disabled={!canSubmitRating}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Summarize performance evaluation, strengths, development areas, and justification for rating differences..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
          />
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <Button
            disabled={!canSubmitRating || isSubmitting || !comments.trim()}
            onClick={handleSubmitRating}
            className="gap-1.5"
          >
            <Send className="w-4 h-4" /> Submit {activeStep?.levelLabel || "Manager Rating"}
          </Button>
        </div>
      </section>
    </div>
  );
}

