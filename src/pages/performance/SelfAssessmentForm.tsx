import React, { useState } from "react";
import { Lock, Save, Send, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { SelfAssessmentFormResponse } from "../../types/hrms";

export interface SelfAssessmentHeaderInfo {
  appraisalPeriod: string;
  employeeName: string;
  employeeId: string;
  department: string;
  designation: string;
  reportingManager: string;
}

interface SelfAssessmentFormProps {
  header: SelfAssessmentHeaderInfo;
  initialData?: SelfAssessmentFormResponse;
  readOnly?: boolean;
  onSaveDraft?: (data: SelfAssessmentFormResponse) => void;
  onSubmit?: (data: SelfAssessmentFormResponse) => void;
}

const DEFAULT_FORM_DATA: SelfAssessmentFormResponse = {
  q1OverallPerformance: 0,
  q2ResponsibilitiesConsistency: 0,
  q3TimeManagement: 0,
  q4WorkQuality: 0,
  q5MajorAchievements: "",
  q6MostValuableContribution: "",
  q7AdditionalInitiatives: "",
  q7_1InitiativesDetails: "",
  q8Communication: 0,
  q9TeamCollaboration: 0,
  q10Adaptability: 0,
  q11ProblemSolving: 0,
  q12OwnershipAccountability: 0,
  q13MajorChallenges: "",
  q14ImprovementAreas: [],
  q14OtherArea: "",
  q14_1ImprovementPlan: "",
  q15LearnedNewSkills: "",
  q15_1NewSkillsDetails: "",
  q16RequiresTraining: "",
  q16_1TrainingDetails: "",
  q17NextPeriodGoals: "",
  q18FutureOpportunities: "",
  q19CareerGrowthExpectation: "",
  q19OtherExpectation: "",
  q19_1CareerExpectationDetails: "",
  q20AdditionalFeedback: "",
  q21JobSatisfaction: 0,
  declarationConfirmed: false,
};

const STANDARD_SCALE = [
  { value: 5, label: "5 – Outstanding" },
  { value: 4, label: "4 – Exceeds Expectations" },
  { value: 3, label: "3 – Meets Expectations" },
  { value: 2, label: "2 – Needs Improvement" },
  { value: 1, label: "1 – Unsatisfactory" },
];

const Q2_SCALE = [
  { value: 5, label: "5 – Always completed responsibilities exceptionally well" },
  { value: 4, label: "4 – Consistently completed responsibilities on time" },
  { value: 3, label: "3 – Generally completed responsibilities as expected" },
  { value: 2, label: "2 – Frequently required follow-ups or improvements" },
  { value: 1, label: "1 – Often failed to complete assigned responsibilities" },
];

const SATISFACTION_SCALE = [
  { value: 5, label: "5 – Very Satisfied" },
  { value: 4, label: "4 – Satisfied" },
  { value: 3, label: "3 – Neutral" },
  { value: 2, label: "2 – Dissatisfied" },
  { value: 1, label: "1 – Very Dissatisfied" },
];

const IMPROVEMENT_OPTIONS = [
  "Time management",
  "Communication",
  "Technical / Job-related skills",
  "Team collaboration",
  "Problem-solving",
  "Work quality and accuracy",
  "Planning and organisation",
  "Leadership and ownership",
  "Other",
];

const CAREER_OPTIONS = [
  "Develop expertise in my current role",
  "Take on additional responsibilities",
  "Move into a senior position",
  "Explore leadership opportunities",
  "Explore opportunities in another department",
  "Other",
];

export function SelfAssessmentForm({
  header,
  initialData,
  readOnly = false,
  onSaveDraft,
  onSubmit,
}: SelfAssessmentFormProps) {
  const [form, setForm] = useState<SelfAssessmentFormResponse>({
    ...DEFAULT_FORM_DATA,
    ...initialData,
  });
  const [errors, setErrors] = useState<string[]>([]);

  const updateField = <K extends keyof SelfAssessmentFormResponse>(
    key: K,
    value: SelfAssessmentFormResponse[K]
  ) => {
    if (readOnly) return;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleImprovementArea = (area: string) => {
    if (readOnly) return;
    setForm((prev) => {
      const exists = prev.q14ImprovementAreas.includes(area);
      const next = exists
        ? prev.q14ImprovementAreas.filter((a) => a !== area)
        : [...prev.q14ImprovementAreas, area];
      return { ...prev, q14ImprovementAreas: next };
    });
  };

  const validate = (): string[] => {
    const errs: string[] = [];
    if (!form.q1OverallPerformance) errs.push("Q1 (Overall performance rating) is required.");
    if (!form.q2ResponsibilitiesConsistency) errs.push("Q2 (Consistency) is required.");
    if (!form.q3TimeManagement) errs.push("Q3 (Time management) is required.");
    if (!form.q4WorkQuality) errs.push("Q4 (Work quality) is required.");
    if (!form.q5MajorAchievements.trim()) errs.push("Q5 (Major achievements) is required.");
    if (!form.q6MostValuableContribution.trim()) errs.push("Q6 (Most valuable contribution) is required.");
    if (!form.q7AdditionalInitiatives) errs.push("Q7 (Additional initiatives) is required.");
    if (form.q7AdditionalInitiatives === "Yes" && !form.q7_1InitiativesDetails?.trim()) {
      errs.push("Q7.1 (Initiatives description) is required when Q7 is Yes.");
    }
    if (!form.q8Communication) errs.push("Q8 (Communication) is required.");
    if (!form.q9TeamCollaboration) errs.push("Q9 (Team collaboration) is required.");
    if (!form.q10Adaptability) errs.push("Q10 (Adaptability) is required.");
    if (!form.q11ProblemSolving) errs.push("Q11 (Problem-solving) is required.");
    if (!form.q12OwnershipAccountability) errs.push("Q12 (Ownership & accountability) is required.");
    if (!form.q13MajorChallenges.trim()) errs.push("Q13 (Major challenges) is required.");
    if (form.q14ImprovementAreas.length === 0) errs.push("Q14 (Select at least one improvement area) is required.");
    if (form.q14ImprovementAreas.includes("Other") && !form.q14OtherArea?.trim()) {
      errs.push("Q14 (Specify 'Other' improvement area) is required.");
    }
    if (!form.q14_1ImprovementPlan.trim()) errs.push("Q14.1 (Improvement plan) is required.");
    if (!form.q15LearnedNewSkills) errs.push("Q15 (New skills learned) is required.");
    if (form.q15LearnedNewSkills === "Yes" && !form.q15_1NewSkillsDetails?.trim()) {
      errs.push("Q15.1 (Skills learned details) is required when Q15 is Yes.");
    }
    if (!form.q16RequiresTraining) errs.push("Q16 (Additional training required) is required.");
    if (form.q16RequiresTraining === "Yes" && !form.q16_1TrainingDetails?.trim()) {
      errs.push("Q16.1 (Training details) is required when Q16 is Yes.");
    }
    if (!form.q17NextPeriodGoals.trim()) errs.push("Q17 (Key goals for next period) is required.");
    if (!form.q19CareerGrowthExpectation) errs.push("Q19 (Career growth expectations) is required.");
    if (form.q19CareerGrowthExpectation === "Other" && !form.q19OtherExpectation?.trim()) {
      errs.push("Q19 (Specify 'Other' career expectation) is required.");
    }
    if (!form.q21JobSatisfaction) errs.push("Q21 (Overall job satisfaction) is required.");
    if (!form.declarationConfirmed) errs.push("Section 8: Please confirm the employee declaration checkbox.");
    return errs;
  };

  const handleSubmit = () => {
    if (readOnly) return;
    const validationErrors = validate();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors([]);
    onSubmit?.(form);
  };

  const renderRatingGroup = (
    label: string,
    value: number,
    onChange: (val: number) => void,
    scale = STANDARD_SCALE
  ) => (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-900">
        {label} <span className="text-rose-500">*</span>
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        {scale.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={readOnly}
              onClick={() => onChange(opt.value)}
              className={`text-left px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                active
                  ? "bg-indigo-50 border-indigo-600 text-indigo-800"
                  : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
              } ${readOnly ? "cursor-default opacity-90" : ""}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Auto-filled Header */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Employee Self-Assessment Form
            </h3>
            <p className="text-xs text-slate-500">Employee Performance Review</p>
          </div>
          {readOnly ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              <Lock className="w-3.5 h-3.5" /> Submitted &amp; Locked
            </span>
          ) : form.lastSavedAt ? (
            <span className="text-xs text-slate-500">
              Draft saved: {new Date(form.lastSavedAt).toLocaleString()}
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-slate-500 block">Appraisal Period</span>
            <span className="font-semibold text-slate-900">{header.appraisalPeriod}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Employee Name</span>
            <span className="font-semibold text-slate-900">{header.employeeName}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Employee ID</span>
            <span className="font-semibold text-slate-900">{header.employeeId}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Department</span>
            <span className="font-semibold text-slate-900">{header.department}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Designation</span>
            <span className="font-semibold text-slate-900">{header.designation}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Reporting Manager</span>
            <span className="font-semibold text-slate-900">{header.reportingManager}</span>
          </div>
        </div>
      </div>

      {/* Section 1 */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Section 1: Overall Performance Assessment
          </h4>
          <p className="text-xs text-slate-500">
            Understand how you perceive your performance during the appraisal period.
          </p>
        </div>
        {renderRatingGroup(
          "Q1. How would you rate your overall performance during this appraisal period?",
          form.q1OverallPerformance,
          (v) => updateField("q1OverallPerformance", v)
        )}
        {renderRatingGroup(
          "Q2. How consistently did you complete your assigned responsibilities and tasks?",
          form.q2ResponsibilitiesConsistency,
          (v) => updateField("q2ResponsibilitiesConsistency", v),
          Q2_SCALE
        )}
        {renderRatingGroup(
          "Q3. How effectively did you manage your time, priorities and deadlines?",
          form.q3TimeManagement,
          (v) => updateField("q3TimeManagement", v)
        )}
        {renderRatingGroup(
          "Q4. How effectively did you maintain the quality and accuracy of your work?",
          form.q4WorkQuality,
          (v) => updateField("q4WorkQuality", v)
        )}
      </section>

      {/* Section 2 */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Section 2: Work Achievements &amp; Contributions
          </h4>
          <p className="text-xs text-slate-500">
            Describe your actual contributions rather than relying only on ratings.
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">
            Q5. What were your major achievements during this appraisal period?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Mention important tasks completed, projects delivered, targets achieved or improvements you contributed to.
          </p>
          <textarea
            rows={3}
            disabled={readOnly}
            value={form.q5MajorAchievements}
            onChange={(e) => updateField("q5MajorAchievements", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">
            Q6. What do you consider your most valuable contribution to your team or the organisation?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            disabled={readOnly}
            value={form.q6MostValuableContribution}
            onChange={(e) => updateField("q6MostValuableContribution", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-2">
            Q7. Did you take any initiatives or responsibilities beyond your regular assigned work?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <div className="flex gap-3">
            {(["Yes", "No"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={readOnly}
                onClick={() => updateField("q7AdditionalInitiatives", opt)}
                className={`px-4 py-1.5 rounded-lg border text-sm font-medium ${
                  form.q7AdditionalInitiatives === opt
                    ? "bg-indigo-50 border-indigo-600 text-indigo-800"
                    : "bg-white border-slate-200 text-slate-700"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
        {form.q7AdditionalInitiatives === "Yes" && (
          <div>
            <label className="block text-sm font-medium text-slate-900 mb-1">
              Q7.1. Please describe the initiatives or additional responsibilities you undertook.{" "}
              <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              disabled={readOnly}
              value={form.q7_1InitiativesDetails || ""}
              onChange={(e) => updateField("q7_1InitiativesDetails", e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
        )}
      </section>

      {/* Section 3 */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Section 3: Professional Skills &amp; Work Behaviour
          </h4>
          <p className="text-xs text-slate-500">
            Evaluate professional qualities and workplace behaviour.
          </p>
        </div>
        {renderRatingGroup(
          "Q8. How effectively do you communicate with your colleagues, reporting manager and other teams?",
          form.q8Communication,
          (v) => updateField("q8Communication", v)
        )}
        {renderRatingGroup(
          "Q9. How effectively do you collaborate and work as part of a team?",
          form.q9TeamCollaboration,
          (v) => updateField("q9TeamCollaboration", v)
        )}
        {renderRatingGroup(
          "Q10. How well do you adapt to new responsibilities, changes and unexpected situations?",
          form.q10Adaptability,
          (v) => updateField("q10Adaptability", v)
        )}
        {renderRatingGroup(
          "Q11. How effectively do you identify problems and take steps to resolve them?",
          form.q11ProblemSolving,
          (v) => updateField("q11ProblemSolving", v)
        )}
        {renderRatingGroup(
          "Q12. How consistently do you demonstrate ownership, accountability and professionalism in your work?",
          form.q12OwnershipAccountability,
          (v) => updateField("q12OwnershipAccountability", v)
        )}
      </section>

      {/* Section 4 */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Section 4: Challenges &amp; Improvement Areas
          </h4>
          <p className="text-xs text-slate-500">
            Identify difficulties, weaknesses and opportunities for improvement.
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">
            Q13. What were the major challenges or difficulties you faced during this appraisal period?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            disabled={readOnly}
            value={form.q13MajorChallenges}
            onChange={(e) => updateField("q13MajorChallenges", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-2">
            Q14. Which areas of your work do you believe need improvement?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {IMPROVEMENT_OPTIONS.map((opt) => {
              const checked = form.q14ImprovementAreas.includes(opt);
              return (
                <label
                  key={opt}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                    checked
                      ? "bg-indigo-50 border-indigo-600 text-indigo-800 font-medium"
                      : "bg-white border-slate-200 text-slate-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={checked}
                    onChange={() => toggleImprovementArea(opt)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  {opt}
                </label>
              );
            })}
          </div>
          {form.q14ImprovementAreas.includes("Other") && (
            <input
              type="text"
              disabled={readOnly}
              placeholder="Please specify other improvement area..."
              value={form.q14OtherArea || ""}
              onChange={(e) => updateField("q14OtherArea", e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">
            Q14.1. Please explain the areas you selected and how you plan to improve them.{" "}
            <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            disabled={readOnly}
            value={form.q14_1ImprovementPlan}
            onChange={(e) => updateField("q14_1ImprovementPlan", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>
      </section>

      {/* Section 5 */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Section 5: Learning &amp; Development
          </h4>
          <p className="text-xs text-slate-500">Understand employee development needs.</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-2">
            Q15. Have you learned any new skills or gained additional knowledge during this appraisal period?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <div className="flex gap-3">
            {(["Yes", "No"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={readOnly}
                onClick={() => updateField("q15LearnedNewSkills", opt)}
                className={`px-4 py-1.5 rounded-lg border text-sm font-medium ${
                  form.q15LearnedNewSkills === opt
                    ? "bg-indigo-50 border-indigo-600 text-indigo-800"
                    : "bg-white border-slate-200 text-slate-700"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
        {form.q15LearnedNewSkills === "Yes" && (
          <div>
            <label className="block text-sm font-medium text-slate-900 mb-1">
              Q15.1. Mention the skills, knowledge or tools you learned.{" "}
              <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={form.q15_1NewSkillsDetails || ""}
              onChange={(e) => updateField("q15_1NewSkillsDetails", e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-2">
            Q16. Do you require any additional training or support to perform your responsibilities more effectively?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <div className="flex gap-3">
            {(["Yes", "No"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={readOnly}
                onClick={() => updateField("q16RequiresTraining", opt)}
                className={`px-4 py-1.5 rounded-lg border text-sm font-medium ${
                  form.q16RequiresTraining === opt
                    ? "bg-indigo-50 border-indigo-600 text-indigo-800"
                    : "bg-white border-slate-200 text-slate-700"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
        {form.q16RequiresTraining === "Yes" && (
          <div>
            <label className="block text-sm font-medium text-slate-900 mb-1">
              Q16.1. What training or support would you like?{" "}
              <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={form.q16_1TrainingDetails || ""}
              onChange={(e) => updateField("q16_1TrainingDetails", e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          </div>
        )}
      </section>

      {/* Section 6 */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Section 6: Future Goals &amp; Career Development
          </h4>
          <p className="text-xs text-slate-500">
            Understand your future expectations and ambitions.
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">
            Q17. What are the key goals you would like to achieve during the next appraisal period?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            disabled={readOnly}
            value={form.q17NextPeriodGoals}
            onChange={(e) => updateField("q17NextPeriodGoals", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">
            Q18. What additional responsibilities or opportunities would you like to take up in the future? (Optional)
          </label>
          <textarea
            rows={2}
            disabled={readOnly}
            value={form.q18FutureOpportunities || ""}
            onChange={(e) => updateField("q18FutureOpportunities", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-2">
            Q19. How would you describe your career growth expectations within the organisation?{" "}
            <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CAREER_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={readOnly}
                onClick={() => updateField("q19CareerGrowthExpectation", opt)}
                className={`text-left px-3 py-2 rounded-lg border text-xs font-medium ${
                  form.q19CareerGrowthExpectation === opt
                    ? "bg-indigo-50 border-indigo-600 text-indigo-800"
                    : "bg-white border-slate-200 text-slate-700"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          {form.q19CareerGrowthExpectation === "Other" && (
            <input
              type="text"
              disabled={readOnly}
              placeholder="Please specify your career growth expectation..."
              value={form.q19OtherExpectation || ""}
              onChange={(e) => updateField("q19OtherExpectation", e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
            />
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">
            Q19.1. Please elaborate on your career expectations. (Optional)
          </label>
          <textarea
            rows={2}
            disabled={readOnly}
            value={form.q19_1CareerExpectationDetails || ""}
            onChange={(e) => updateField("q19_1CareerExpectationDetails", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>
      </section>

      {/* Section 7 */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h4 className="text-sm font-bold text-slate-900">Section 7: Overall Feedback</h4>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">
            Q20. Is there anything else you would like management to know about your performance, contributions or experience during this appraisal period? (Optional)
          </label>
          <textarea
            rows={3}
            disabled={readOnly}
            value={form.q20AdditionalFeedback || ""}
            onChange={(e) => updateField("q20AdditionalFeedback", e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
          />
        </div>
        {renderRatingGroup(
          "Q21. How would you rate your overall job satisfaction during this appraisal period?",
          form.q21JobSatisfaction,
          (v) => updateField("q21JobSatisfaction", v),
          SATISFACTION_SCALE
        )}
      </section>

      {/* Section 8 */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h4 className="text-sm font-bold text-slate-900">Section 8: Employee Declaration</h4>
        <p className="text-xs text-slate-600">
          I confirm that the information provided in this self-assessment is accurate and reflects my understanding of my performance and contributions during the appraisal period.
        </p>
        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
          <input
            type="checkbox"
            disabled={readOnly}
            checked={form.declarationConfirmed}
            onChange={(e) => updateField("declarationConfirmed", e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          I confirm that I have reviewed and submitted my self-assessment.
        </label>

        {errors.length > 0 && (
          <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800">
              <AlertCircle className="w-4 h-4" /> Please complete the following required fields:
            </div>
            <ul className="list-disc list-inside text-xs text-rose-700 space-y-0.5">
              {errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {!readOnly && (
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <Button
              variant="outline"
              onClick={() => onSaveDraft?.(form)}
              className="gap-1.5"
            >
              <Save className="w-4 h-4" /> Save as Draft
            </Button>
            <Button onClick={handleSubmit} className="gap-1.5">
              <Send className="w-4 h-4" /> Submit Self-Assessment
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

