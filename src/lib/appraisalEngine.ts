import {
  AppraisalAssessment,
  AppraisalHrEvaluation,
  AppraisalWorkflowStatus,
  AppraisalWorkflowStep,
  Employee,
} from "../types/hrms";

export const RATING_SCALE_LABELS: Record<number, string> = {
  1: "Unsatisfactory",
  2: "Needs Improvement",
  3: "Meets Expectations",
  4: "Exceeds Expectations",
  5: "Outstanding",
};

export function getRatingLabel(rating: number): string {
  const rounded = Math.min(5, Math.max(1, Math.round(rating)));
  return RATING_SCALE_LABELS[rounded] || "Meets Expectations";
}

/**
 * Dynamically builds the multi-level reporting hierarchy for an employee:
 * Employee (Self-Assessment) -> Level 1..N Managers -> HR Evaluation -> Final Management.
 * Includes cycle-detection to prevent infinite loops on malformed manager chains.
 */
export function buildDynamicWorkflowSteps(
  employee: Employee,
  allEmployees: Employee[]
): AppraisalWorkflowStep[] {
  const steps: AppraisalWorkflowStep[] = [
    {
      stepOrder: 1,
      stageRole: "EMPLOYEE",
      levelLabel: "Self-Assessment",
      reviewerEmployeeId: employee.id,
      reviewerName: `${employee.firstName} ${employee.lastName}`,
      status: "ACTIVE",
    },
  ];

  const visited = new Set<string>([employee.id]);
  let currentManagerId = employee.managerId;
  let level = 1;

  while (currentManagerId && !visited.has(currentManagerId)) {
    visited.add(currentManagerId);
    const manager = allEmployees.find(
      (e) => e.id === currentManagerId || e.employeeCode === currentManagerId
    );
    if (!manager) break;

    steps.push({
      stepOrder: steps.length + 1,
      stageRole: "MANAGER",
      levelLabel: `Level ${level} Manager`,
      reviewerEmployeeId: manager.id,
      reviewerName: `${manager.firstName} ${manager.lastName}`,
      status: "PENDING",
    });

    currentManagerId = manager.managerId;
    level += 1;
  }

  steps.push({
    stepOrder: steps.length + 1,
    stageRole: "HR",
    levelLabel: "HR Evaluation",
    reviewerName: "HR People Operations",
    status: "PENDING",
  });

  steps.push({
    stepOrder: steps.length + 1,
    stageRole: "MANAGEMENT",
    levelLabel: "Final Management",
    reviewerName: "Executive Management",
    status: "PENDING",
  });

  return steps;
}

export function getStatusForActiveStep(
  step: AppraisalWorkflowStep | undefined
): AppraisalWorkflowStatus {
  if (!step) return "APPROVED";
  switch (step.stageRole) {
    case "EMPLOYEE":
      return "SELF_ASSESSMENT_PENDING";
    case "MANAGER":
      return step.levelLabel.startsWith("Level 1")
        ? "MANAGER_REVIEW_PENDING"
        : "HIGHER_REVIEW_PENDING";
    case "HR":
      return "HR_REVIEW_PENDING";
    case "MANAGEMENT":
      return "MANAGEMENT_REVIEW_PENDING";
    default:
      return "NOT_STARTED";
  }
}

export function computeReferenceAverage(
  assessments: AppraisalAssessment[],
  hrEvaluation?: AppraisalHrEvaluation
): number {
  const scores: number[] = assessments.map((a) => a.overallRating);
  if (hrEvaluation) {
    scores.push(hrEvaluation.hrRating);
  }
  if (scores.length === 0) return 0;
  const sum = scores.reduce((acc, v) => acc + v, 0);
  return Number((sum / scores.length).toFixed(2));
}

