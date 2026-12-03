import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import {
  Employee,
  Department,
  Designation,
  Branch,
  Company,
  AttendanceRecord,
  AttendanceRegularization,
  LeaveType,
  LeaveRequest,
  Holiday,
  Shift,
  SalaryStructure,
  PayrollRecord,
  Payslip,
  EmployeeDocument,
  NotificationItem,
  AuditLog,
  CompanySettings,
  JobPosting,
  Candidate,
  CompanyAsset,
  PerformanceGoal,
  AppraisalReview,
  AppraisalCycle,
  AppraisalCycleStatus,
  EmployeeKraAssignment,
  KraKpiItem,
  EmployeeAppraisalRecord,
  AppraisalAssessment,
  AppraisalHrEvaluation,
  AppraisalFinalDecision,
  OnboardingConfig,
  CandidateDossier,
  CandidateUploadedDoc,
} from "../types/hrms";
import { storage, STORAGE_KEYS } from "./storage";
import { buildDynamicWorkflowSteps, getStatusForActiveStep } from "./appraisalEngine";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "./firebase/config";
import { useAuth } from "./authContext";
import { useToast } from "./toastContext";
import { calculateSalaryComponents, recordAuditLog } from "./utils";
import {
  initialJobs,
  initialCandidates,
  initialAssets,
  initialGoals,
  initialAppraisals,
  initialAppraisalCycles,
  initialKraAssignments,
  initialEmployeeAppraisals,
  initialOnboardingConfig,
  initialOnboardingDossiers,
} from "./seedData";

interface HrmsContextType {
  // State
  company: Company;
  employees: Employee[];
  departments: Department[];
  designations: Designation[];
  branches: Branch[];
  attendance: AttendanceRecord[];
  regularizations: AttendanceRegularization[];
  leaveTypes: LeaveType[];
  leaveRequests: LeaveRequest[];
  holidays: Holiday[];
  shifts: Shift[];
  salaryStructures: SalaryStructure[];
  payroll: PayrollRecord[];
  payslips: Payslip[];
  documents: EmployeeDocument[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  settings: CompanySettings;
  jobs: JobPosting[];
  candidates: Candidate[];
  assets: CompanyAsset[];
  performanceGoals: PerformanceGoal[];
  appraisalReviews: AppraisalReview[];
  appraisalCycles: AppraisalCycle[];
  kraAssignments: EmployeeKraAssignment[];
  employeeAppraisals: EmployeeAppraisalRecord[];

  // Performance & Appraisal Module Actions
  createAppraisalCycle: (cycle: Omit<AppraisalCycle, "id" | "createdAt">) => AppraisalCycle;
  updateCycleStatus: (cycleId: string, status: AppraisalCycleStatus) => void;
  assignEmployeeKra: (employeeId: string, cycleId: string, item: Omit<KraKpiItem, "id" | "assignedDate">) => void;
  submitAppraisalStep: (recordId: string, assessment: Omit<AppraisalAssessment, "id" | "submittedAt">) => void;
  submitHrEvaluation: (recordId: string, evaluation: Omit<AppraisalHrEvaluation, "evaluatedAt">) => void;
  submitFinalDecision: (recordId: string, decision: Omit<AppraisalFinalDecision, "decidedAt">) => void;
  publishAppraisal: (recordId: string, actorName: string) => void;

  // Actions
  addEmployee: (employee: Omit<Employee, "id">) => Employee;
  updateEmployee: (id: string, updates: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;

  addDepartment: (dept: Omit<Department, "id">) => Department;
  updateDepartment: (id: string, updates: Partial<Department>) => void;
  deleteDepartment: (id: string) => void;

  updateCompany: (updates: Partial<Company>) => void;
  addBranch: (branch: Omit<Branch, "id" | "headCount">) => Branch;
  updateBranch: (id: string, updates: Partial<Branch>) => void;
  deleteBranch: (id: string) => boolean;
  transferBranchEmployees: (fromBranchId: string, toBranchId: string) => void;

  addShift: (shift: Omit<Shift, "id">) => Shift;
  updateShift: (id: string, updates: Partial<Shift>) => void;

  applyLeave: (request: Omit<LeaveRequest, "id" | "appliedDate" | "status">) => void;
  approveLeave: (id: string) => void;
  rejectLeave: (id: string, reason?: string) => void;

  applyRegularization: (reg: Omit<AttendanceRegularization, "id" | "appliedDate" | "status">) => void;
  approveRegularization: (id: string) => void;
  rejectRegularization: (id: string, comment?: string) => void;

  punchAttendance: (employeeId: string, type: "IN" | "OUT") => void;
  processPayrollRun: (month: string, employeeIds: string[]) => void;

  updateLeavePolicy: (id: string, updates: Partial<LeaveType>) => void;
  updateSettings: (updates: Partial<CompanySettings>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  uploadDocument: (doc: Omit<EmployeeDocument, "id" | "uploadDate">, options?: { silent?: boolean }) => void;
  uploadBatchDocuments: (docs: Omit<EmployeeDocument, "id" | "uploadDate">[]) => void;
  resetAllData: () => void;

  // New modules actions
  addJob: (job: Omit<JobPosting, "id" | "postedDate" | "applicantsCount">) => JobPosting;
  updateJobStatus: (id: string, status: JobPosting["status"]) => void;
  addCandidate: (candidate: Omit<Candidate, "id" | "appliedDate">) => Candidate;
  updateCandidateStage: (id: string, stage: Candidate["stage"]) => void;
  addAsset: (asset: Omit<CompanyAsset, "id">) => CompanyAsset;
  allocateAsset: (assetId: string, employeeId: string, employeeName: string) => void;
  returnAsset: (assetId: string) => void;
  addGoal: (goal: Omit<PerformanceGoal, "id">) => PerformanceGoal;
  updateGoalProgress: (id: string, progress: number) => void;
  submitAppraisalReview: (reviewId: string, managerRating: number, feedback: string) => void;

  // Dynamic Onboarding Engine State & Actions
  onboardingConfig: OnboardingConfig;
  onboardingDossiers: CandidateDossier[];
  getCandidateDossier: (employeeId: string) => CandidateDossier | undefined;
  saveOnboardingDraft: (employeeId: string, formData: Record<string, any>, currentSectionId?: string) => void;
  submitOnboarding: (employeeId: string, formData: Record<string, any>, uploadedDocs: CandidateUploadedDoc[]) => void;
  reviewOnboardingDossier: (employeeId: string, action: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT', notes?: string) => void;
  updateOnboardingConfig: (updates: Partial<OnboardingConfig>) => void;
  publishOnboardingConfig: () => void;
  uploadCandidateDocument: (employeeId: string, requirementId: string, fileData: { name: string; size: string; type: string; url?: string }) => void;
  removeCandidateDocument: (employeeId: string, requirementId: string) => void;
}

const HrmsContext = createContext<HrmsContextType | undefined>(undefined);

export const HrmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const toast = useToast();

  // Load state from localStorage
  const [company, setCompany] = useState<Company>(() => storage.get(STORAGE_KEYS.COMPANY, {} as Company));
  const [employees, setEmployees] = useState<Employee[]>(() => storage.get(STORAGE_KEYS.EMPLOYEES, []));
  const [departments, setDepartments] = useState<Department[]>(() => storage.get(STORAGE_KEYS.DEPARTMENTS, []));
  const [designations, setDesignations] = useState<Designation[]>(() => storage.get(STORAGE_KEYS.DESIGNATIONS, []));
  const [branches, setBranches] = useState<Branch[]>(() => storage.get(STORAGE_KEYS.BRANCHES, []));
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() => storage.get(STORAGE_KEYS.ATTENDANCE, []));
  const [regularizations, setRegularizations] = useState<AttendanceRegularization[]>(() =>
    storage.get(STORAGE_KEYS.REGULARIZATIONS, [])
  );
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>(() => storage.get(STORAGE_KEYS.LEAVE_TYPES, []));
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => storage.get(STORAGE_KEYS.LEAVE_REQUESTS, []));
  const [holidays, setHolidays] = useState<Holiday[]>(() => storage.get(STORAGE_KEYS.HOLIDAYS, []));
  const [shifts, setShifts] = useState<Shift[]>(() => storage.get(STORAGE_KEYS.SHIFTS, []));
  const [salaryStructures, setSalaryStructures] = useState<SalaryStructure[]>(() =>
    storage.get(STORAGE_KEYS.SALARY_STRUCTURES, [])
  );
  const [payroll, setPayroll] = useState<PayrollRecord[]>(() => storage.get(STORAGE_KEYS.PAYROLL, []));
  const [payslips, setPayslips] = useState<Payslip[]>(() => storage.get(STORAGE_KEYS.PAYSLIPS, []));
  const [documents, setDocuments] = useState<EmployeeDocument[]>(() => storage.get(STORAGE_KEYS.DOCUMENTS, []));
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    storage.get(STORAGE_KEYS.NOTIFICATIONS, [])
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => storage.get(STORAGE_KEYS.AUDIT_LOGS, []));
  const [settings, setSettings] = useState<CompanySettings>(() => storage.get(STORAGE_KEYS.SETTINGS, {} as CompanySettings));
  const [jobs, setJobs] = useState<JobPosting[]>(() => {
    const data = storage.get<JobPosting[]>(STORAGE_KEYS.JOBS, []);
    return data && data.length > 0 ? data : initialJobs;
  });
  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    const data = storage.get<Candidate[]>(STORAGE_KEYS.CANDIDATES, []);
    return data && data.length > 0 ? data : initialCandidates;
  });
  const [assets, setAssets] = useState<CompanyAsset[]>(() => {
    const data = storage.get<CompanyAsset[]>(STORAGE_KEYS.ASSETS, []);
    return data && data.length > 0 ? data : initialAssets;
  });
  const [performanceGoals, setPerformanceGoals] = useState<PerformanceGoal[]>(() => {
    const data = storage.get<PerformanceGoal[]>(STORAGE_KEYS.GOALS, []);
    return data && data.length > 0 ? data : initialGoals;
  });
  const [appraisalReviews, setAppraisalReviews] = useState<AppraisalReview[]>(() => {
    const data = storage.get<AppraisalReview[]>(STORAGE_KEYS.APPRAISALS, []);
    return data && data.length > 0 ? data : initialAppraisals;
  });

  const [appraisalCycles, setAppraisalCycles] = useState<AppraisalCycle[]>(() => {
    const data = storage.get<AppraisalCycle[]>("ga_hrms_appraisal_cycles", []);
    return data && data.length > 0 ? data : initialAppraisalCycles;
  });

  const [kraAssignments, setKraAssignments] = useState<EmployeeKraAssignment[]>(() => {
    const data = storage.get<EmployeeKraAssignment[]>("ga_hrms_kra_assignments", []);
    return data && data.length > 0 ? data : initialKraAssignments;
  });

  const [employeeAppraisals, setEmployeeAppraisals] = useState<EmployeeAppraisalRecord[]>(() => {
    const data = storage.get<EmployeeAppraisalRecord[]>("ga_hrms_employee_appraisals", []);
    return data && data.length > 0 ? data : initialEmployeeAppraisals;
  });

  // Real-time Firestore sync for Appraisal Cycles, KRA Assignments & Employee Appraisals
  useEffect(() => {
    const unsubCycles = onSnapshot(
      collection(db, "appraisal_cycles"),
      (snap) => {
        if (!snap.empty) {
          const items = snap.docs.map((d) => d.data() as AppraisalCycle);
          setAppraisalCycles(items);
          storage.set("ga_hrms_appraisal_cycles", items);
        }
      },
      (err) => console.warn("Firestore appraisal_cycles sync skipped:", err.message)
    );

    const unsubKras = onSnapshot(
      collection(db, "kra_assignments"),
      (snap) => {
        if (!snap.empty) {
          const items = snap.docs.map((d) => d.data() as EmployeeKraAssignment);
          setKraAssignments(items);
          storage.set("ga_hrms_kra_assignments", items);
        }
      },
      (err) => console.warn("Firestore kra_assignments sync skipped:", err.message)
    );

    const unsubAppraisals = onSnapshot(
      collection(db, "employee_appraisals"),
      (snap) => {
        if (!snap.empty) {
          const items = snap.docs.map((d) => d.data() as EmployeeAppraisalRecord);
          setEmployeeAppraisals(items);
          storage.set("ga_hrms_employee_appraisals", items);
        }
      },
      (err) => console.warn("Firestore employee_appraisals sync skipped:", err.message)
    );

    return () => {
      unsubCycles();
      unsubKras();
      unsubAppraisals();
    };
  }, []);
  const [onboardingConfig, setOnboardingConfig] = useState<OnboardingConfig>(() => {
    const data = storage.get<OnboardingConfig | null>(STORAGE_KEYS.ONBOARDING_CONFIG, null);
    return data && data.sections ? data : initialOnboardingConfig;
  });
  const [onboardingDossiers, setOnboardingDossiers] = useState<CandidateDossier[]>(() => {
    const data = storage.get<CandidateDossier[]>(STORAGE_KEYS.ONBOARDING_DOSSIERS, []);
    return data && data.length > 0 ? data : initialOnboardingDossiers;
  });

  // Ensure seed data is synced into storage if initially empty
  useEffect(() => {
    if (jobs.length > 0 && storage.get<JobPosting[]>(STORAGE_KEYS.JOBS, []).length === 0) {
      storage.set(STORAGE_KEYS.JOBS, jobs);
    }
    if (candidates.length > 0 && storage.get<Candidate[]>(STORAGE_KEYS.CANDIDATES, []).length === 0) {
      storage.set(STORAGE_KEYS.CANDIDATES, candidates);
    }
    if (assets.length > 0 && storage.get<CompanyAsset[]>(STORAGE_KEYS.ASSETS, []).length === 0) {
      storage.set(STORAGE_KEYS.ASSETS, assets);
    }
    if (performanceGoals.length > 0 && storage.get<PerformanceGoal[]>(STORAGE_KEYS.GOALS, []).length === 0) {
      storage.set(STORAGE_KEYS.GOALS, performanceGoals);
    }
    if (appraisalReviews.length > 0 && storage.get<AppraisalReview[]>(STORAGE_KEYS.APPRAISALS, []).length === 0) {
      storage.set(STORAGE_KEYS.APPRAISALS, appraisalReviews);
    }
    if (!storage.get<OnboardingConfig | null>(STORAGE_KEYS.ONBOARDING_CONFIG, null)) {
      storage.set(STORAGE_KEYS.ONBOARDING_CONFIG, onboardingConfig);
    }
    if (storage.get<CandidateDossier[]>(STORAGE_KEYS.ONBOARDING_DOSSIERS, []).length === 0) {
      storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, onboardingDossiers);
    }
  }, [jobs, candidates, assets, performanceGoals, appraisalReviews, onboardingConfig, onboardingDossiers]);

  // Subscribe to storage changes
  useEffect(() => {
    const unsubscribe = storage.subscribe(({ key, value }) => {
      switch (key) {
        case STORAGE_KEYS.COMPANY: setCompany(value); break;
        case STORAGE_KEYS.EMPLOYEES: setEmployees(value); break;
        case STORAGE_KEYS.DEPARTMENTS: setDepartments(value); break;
        case STORAGE_KEYS.DESIGNATIONS: setDesignations(value); break;
        case STORAGE_KEYS.BRANCHES: setBranches(value); break;
        case STORAGE_KEYS.ATTENDANCE: setAttendance(value); break;
        case STORAGE_KEYS.REGULARIZATIONS: setRegularizations(value); break;
        case STORAGE_KEYS.LEAVE_TYPES: setLeaveTypes(value); break;
        case STORAGE_KEYS.LEAVE_REQUESTS: setLeaveRequests(value); break;
        case STORAGE_KEYS.HOLIDAYS: setHolidays(value); break;
        case STORAGE_KEYS.SHIFTS: setShifts(value); break;
        case STORAGE_KEYS.SALARY_STRUCTURES: setSalaryStructures(value); break;
        case STORAGE_KEYS.PAYROLL: setPayroll(value); break;
        case STORAGE_KEYS.PAYSLIPS: setPayslips(value); break;
        case STORAGE_KEYS.DOCUMENTS: setDocuments(value); break;
        case STORAGE_KEYS.NOTIFICATIONS: setNotifications(value); break;
        case STORAGE_KEYS.AUDIT_LOGS: setAuditLogs(value); break;
        case STORAGE_KEYS.SETTINGS: setSettings(value); break;
        case STORAGE_KEYS.JOBS: setJobs(value); break;
        case STORAGE_KEYS.CANDIDATES: setCandidates(value); break;
        case STORAGE_KEYS.ASSETS: setAssets(value); break;
        case STORAGE_KEYS.GOALS: setPerformanceGoals(value); break;
        case STORAGE_KEYS.APPRAISALS: setAppraisalReviews(value); break;
        case "*":
          // Storage cleared
          window.location.reload();
          break;
      }
    });
    return unsubscribe;
  }, []);

  // --- EMPLOYEE CRUD ---
  const addEmployee = useCallback((data: Omit<Employee, "id">): Employee => {
    const newId = `EMP-${1000 + employees.length + 1}`;
    const newEmployee: Employee = {
      ...data,
      id: newId,
      employeeCode: newId,
    };

    const updatedEmployees = [newEmployee, ...employees];
    storage.set(STORAGE_KEYS.EMPLOYEES, updatedEmployees);
    setEmployees(updatedEmployees);

    // Auto-create salary structure
    const comp = calculateSalaryComponents(newEmployee.monthlyCtc);
    const newSalary: SalaryStructure = {
      employeeId: newId,
      monthlyCtc: newEmployee.monthlyCtc,
      annualCtc: newEmployee.annualCtc,
      basic: comp.basic,
      hra: comp.hra,
      specialAllowance: comp.specialAllowance,
      conveyance: comp.conveyance,
      medicalAllowance: comp.medicalAllowance,
      bonus: 0,
      pfEmployee: comp.pfEmployee,
      esicEmployee: comp.esicEmployee,
      professionalTax: comp.professionalTax,
      tdsMonthly: comp.tdsMonthly,
      otherDeductions: 0,
    };
    const updatedSalaries = [...salaryStructures, newSalary];
    storage.set(STORAGE_KEYS.SALARY_STRUCTURES, updatedSalaries);
    setSalaryStructures(updatedSalaries);

    // Initial attendance for today (Present)
    const todayStr = "2026-11-20";
    const newAtt: AttendanceRecord = {
      id: `att-${todayStr}-${newId}`,
      employeeId: newId,
      date: todayStr,
      shiftId: newEmployee.shiftId || "shift-gen",
      firstIn: "09:30",
      lastOut: null,
      workingHours: 0,
      lateMinutes: 0,
      status: "PRESENT",
      punches: [
        {
          id: `p-${newId}-1`,
          time: "09:30",
          type: "IN",
          source: "WEB",
          location: "Web Portal Self-Checkin",
        },
      ],
    };
    const updatedAtt = [newAtt, ...attendance];
    storage.set(STORAGE_KEYS.ATTENDANCE, updatedAtt);
    setAttendance(updatedAtt);

    // Audit log & toast
    recordAuditLog(
      "Employee Onboarded",
      "EMPLOYEE",
      `New employee ${newEmployee.firstName} ${newEmployee.lastName} (${newId}) created with CTC ₹${(newEmployee.annualCtc / 100000).toFixed(1)}L.`,
      user || undefined
    );
    toast.success(`Employee ${newEmployee.firstName} ${newEmployee.lastName} onboarded successfully!`);

    return newEmployee;
  }, [employees, salaryStructures, attendance, user, toast]);

  const updateEmployee = useCallback((id: string, updates: Partial<Employee>) => {
    const updated = employees.map((emp) => (emp.id === id ? { ...emp, ...updates } : emp));
    storage.set(STORAGE_KEYS.EMPLOYEES, updated);
    setEmployees(updated);

    // If salary changed, update salary structure
    if (updates.monthlyCtc) {
      const comp = calculateSalaryComponents(updates.monthlyCtc);
      const updatedSalaries = salaryStructures.map((s) =>
        s.employeeId === id
          ? {
              ...s,
              monthlyCtc: updates.monthlyCtc!,
              annualCtc: updates.monthlyCtc! * 12,
              basic: comp.basic,
              hra: comp.hra,
              specialAllowance: comp.specialAllowance,
              pfEmployee: comp.pfEmployee,
              esicEmployee: comp.esicEmployee,
              tdsMonthly: comp.tdsMonthly,
            }
          : s
      );
      storage.set(STORAGE_KEYS.SALARY_STRUCTURES, updatedSalaries);
      setSalaryStructures(updatedSalaries);
    }

    recordAuditLog("Employee Record Updated", "EMPLOYEE", `Employee ID ${id} profile details modified.`, user || undefined);
    toast.success("Employee profile updated successfully.");
  }, [employees, salaryStructures, user, toast]);

  const deleteEmployee = useCallback((id: string) => {
    const empToDelete = employees.find((e) => e.id === id);
    const updated = employees.filter((e) => e.id !== id);
    storage.set(STORAGE_KEYS.EMPLOYEES, updated);
    setEmployees(updated);

    recordAuditLog(
      "Employee Terminated/Deleted",
      "EMPLOYEE",
      `Employee ${empToDelete?.firstName || ""} (${id}) removed from system.`,
      user || undefined,
      "WARNING"
    );
    toast.info(`Employee ${empToDelete?.firstName || id} removed from directory.`);
  }, [employees, user, toast]);

  // --- DEPARTMENT CRUD ---
  const addDepartment = useCallback((data: Omit<Department, "id">): Department => {
    const newId = `dept-${Date.now()}`;
    const newDept: Department = { ...data, id: newId };
    const updated = [...departments, newDept];
    storage.set(STORAGE_KEYS.DEPARTMENTS, updated);
    setDepartments(updated);

    recordAuditLog("Department Created", "DEPARTMENT", `New department ${newDept.name} added.`, user || undefined);
    toast.success(`Department "${newDept.name}" created.`);
    return newDept;
  }, [departments, user, toast]);

  const updateDepartment = useCallback((id: string, updates: Partial<Department>) => {
    const updated = departments.map((d) => (d.id === id ? { ...d, ...updates } : d));
    storage.set(STORAGE_KEYS.DEPARTMENTS, updated);
    setDepartments(updated);
    toast.success("Department details updated.");
  }, [departments, toast]);

  const deleteDepartment = useCallback((id: string) => {
    const dept = departments.find((d) => d.id === id);
    const updated = departments.filter((d) => d.id !== id);
    storage.set(STORAGE_KEYS.DEPARTMENTS, updated);
    setDepartments(updated);
    toast.info(`Department "${dept?.name || id}" removed.`);
  }, [departments, toast]);

  // --- COMPANY & BRANCH CRUD ---
  const updateCompany = useCallback((updates: Partial<Company>) => {
    const updated = { ...company, ...updates };
    storage.set(STORAGE_KEYS.COMPANY, updated);
    setCompany(updated);
    recordAuditLog("Company Profile Updated", "SETTINGS", "Company details updated.", user || undefined);
    toast.success("Organization profile updated successfully.");
  }, [company, user, toast]);

  const addBranch = useCallback((data: Omit<Branch, "id" | "headCount">): Branch => {
    const newId = `branch-${Date.now()}`;
    const newBranch: Branch = { ...data, id: newId, headCount: 0 };
    const updated = [...branches, newBranch];
    storage.set(STORAGE_KEYS.BRANCHES, updated);
    setBranches(updated);
    recordAuditLog("Branch Created", "SETTINGS", `Branch "${newBranch.name}" created (${newBranch.city}).`, user || undefined);
    toast.success(`Branch "${newBranch.name}" created successfully.`);
    return newBranch;
  }, [branches, user, toast]);

  const updateBranch = useCallback((id: string, updates: Partial<Branch>) => {
    const updated = branches.map((b) => (b.id === id ? { ...b, ...updates } : b));
    storage.set(STORAGE_KEYS.BRANCHES, updated);
    setBranches(updated);
    recordAuditLog("Branch Updated", "SETTINGS", `Branch details updated.`, user || undefined);
    toast.success("Branch details updated successfully.");
  }, [branches, user, toast]);

  const deleteBranch = useCallback((id: string): boolean => {
    const branch = branches.find((b) => b.id === id);
    const branchEmps = employees.filter((e) => e.branchId === id);
    if (branchEmps.length > 0) {
      toast.error(`Cannot delete "${branch?.name || id}" because ${branchEmps.length} active employee(s) are assigned to it.`);
      return false;
    }
    const updated = branches.filter((b) => b.id !== id);
    storage.set(STORAGE_KEYS.BRANCHES, updated);
    setBranches(updated);
    recordAuditLog("Branch Deleted", "SETTINGS", `Branch "${branch?.name || id}" removed.`, user || undefined, "WARNING");
    toast.info(`Branch "${branch?.name || id}" removed.`);
    return true;
  }, [branches, employees, user, toast]);

  const transferBranchEmployees = useCallback((fromBranchId: string, toBranchId: string) => {
    const fromBranch = branches.find((b) => b.id === fromBranchId);
    const toBranch = branches.find((b) => b.id === toBranchId);
    const affected = employees.filter((e) => e.branchId === fromBranchId);
    if (affected.length === 0) return;

    const updated = employees.map((e) => (e.branchId === fromBranchId ? { ...e, branchId: toBranchId } : e));
    storage.set(STORAGE_KEYS.EMPLOYEES, updated);
    setEmployees(updated);

    recordAuditLog(
      "Branch Staff Transfer",
      "EMPLOYEE",
      `Transferred ${affected.length} staff member(s) from "${fromBranch?.name || fromBranchId}" to "${toBranch?.name || toBranchId}".`,
      user || undefined
    );
    toast.success(`Successfully shifted ${affected.length} employee(s) to ${toBranch?.name || toBranchId}.`);
  }, [branches, employees, user, toast]);

  // --- SHIFTS ---
  const addShift = useCallback((data: Omit<Shift, "id">): Shift => {
    const newId = `shift-${Date.now()}`;
    const newShift: Shift = { ...data, id: newId };
    const updated = [...shifts, newShift];
    storage.set(STORAGE_KEYS.SHIFTS, updated);
    setShifts(updated);
    toast.success(`Shift "${newShift.name}" created.`);
    return newShift;
  }, [shifts, toast]);

  const updateShift = useCallback((id: string, updates: Partial<Shift>) => {
    const updated = shifts.map((s) => (s.id === id ? { ...s, ...updates } : s));
    storage.set(STORAGE_KEYS.SHIFTS, updated);
    setShifts(updated);
    toast.success("Shift policy updated.");
  }, [shifts, toast]);

  // --- LEAVE WORKFLOW ---
  const applyLeave = useCallback((requestData: Omit<LeaveRequest, "id" | "appliedDate" | "status">) => {
    const newId = `lr-${Date.now()}`;
    const newRequest: LeaveRequest = {
      ...requestData,
      id: newId,
      status: "PENDING",
      appliedDate: "2026-11-20",
    };
    const updated = [newRequest, ...leaveRequests];
    storage.set(STORAGE_KEYS.LEAVE_REQUESTS, updated);
    setLeaveRequests(updated);

    // Add notification
    const emp = employees.find((e) => e.id === requestData.employeeId);
    const lt = leaveTypes.find((t) => t.id === requestData.leaveTypeId);
    const newNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      title: "New Leave Application",
      message: `${emp?.firstName || "Employee"} applied for ${requestData.days} day(s) ${lt?.name || "Leave"}.`,
      type: "leave",
      timestamp: "Just now",
      isRead: false,
      link: "/leave/requests",
    };
    storage.set(STORAGE_KEYS.NOTIFICATIONS, [newNotif, ...notifications]);
    setNotifications([newNotif, ...notifications]);

    recordAuditLog(
      "Leave Application Submitted",
      "LEAVE",
      `Employee ${requestData.employeeId} applied for ${requestData.days} days (${requestData.fromDate} to ${requestData.toDate}).`,
      user || undefined
    );
    toast.success("Leave application submitted for approval!");
  }, [leaveRequests, employees, leaveTypes, notifications, user, toast]);

  const approveLeave = useCallback((id: string) => {
    const req = leaveRequests.find((r) => r.id === id);
    if (!req) return;

    const updated = leaveRequests.map((r) =>
      r.id === id
        ? {
            ...r,
            status: "APPROVED" as const,
            reviewedBy: user?.name || "HR Admin",
            reviewedAt: "2026-11-20",
          }
        : r
    );
    storage.set(STORAGE_KEYS.LEAVE_REQUESTS, updated);
    setLeaveRequests(updated);

    // If leave covers today, update today's attendance to LEAVE
    const todayStr = "2026-11-20";
    if (req.fromDate <= todayStr && req.toDate >= todayStr) {
      const updatedAtt = attendance.map((a) =>
        a.employeeId === req.employeeId && a.date === todayStr
          ? { ...a, status: "LEAVE" as const, firstIn: null, lastOut: null, workingHours: 0 }
          : a
      );
      storage.set(STORAGE_KEYS.ATTENDANCE, updatedAtt);
      setAttendance(updatedAtt);
    }

    recordAuditLog("Leave Request Approved", "LEAVE", `Leave request ${id} approved for employee ${req.employeeId}.`, user || undefined);
    toast.success("Leave request approved successfully.");
  }, [leaveRequests, attendance, user, toast]);

  const rejectLeave = useCallback((id: string, reason?: string) => {
    const updated = leaveRequests.map((r) =>
      r.id === id
        ? {
            ...r,
            status: "REJECTED" as const,
            reviewedBy: user?.name || "HR Admin",
            reviewedAt: "2026-11-20",
            rejectionReason: reason || "Operational requirement at current sprint.",
          }
        : r
    );
    storage.set(STORAGE_KEYS.LEAVE_REQUESTS, updated);
    setLeaveRequests(updated);

    recordAuditLog("Leave Request Rejected", "LEAVE", `Leave request ${id} rejected. Reason: ${reason || "N/A"}`, user || undefined, "WARNING");
    toast.info("Leave request marked as rejected.");
  }, [leaveRequests, user, toast]);

  // --- ATTENDANCE REGULARIZATION ---
  const applyRegularization = useCallback(
    (data: Omit<AttendanceRegularization, "id" | "appliedDate" | "status">) => {
      const newId = `reg-${Date.now()}`;
      const newReg: AttendanceRegularization = {
        ...data,
        id: newId,
        status: "PENDING",
        appliedDate: "2026-11-20",
      };
      const updated = [newReg, ...regularizations];
      storage.set(STORAGE_KEYS.REGULARIZATIONS, updated);
      setRegularizations(updated);

      toast.success("Attendance regularization request submitted!");
    },
    [regularizations, toast]
  );

  const approveRegularization = useCallback(
    (id: string) => {
      const reg = regularizations.find((r) => r.id === id);
      if (!reg) return;

      // Self-approval policy guard: Prevent any user from self-approving their own regularization
      if (reg.employeeId === user?.employeeId || reg.employeeId === user?.id) {
        toast.error("Compliance Violation: Self-approval is prohibited. An independent approver must review your request.");
        return;
      }

      const updatedRegs = regularizations.map((r) =>
        r.id === id ? { ...r, status: "APPROVED" as const, approvedBy: user?.name || "Manager" } : r
      );
      storage.set(STORAGE_KEYS.REGULARIZATIONS, updatedRegs);
      setRegularizations(updatedRegs);

      // Update the attendance record
      const updatedAtt = attendance.map((a) => {
        if (a.employeeId === reg.employeeId && a.date === reg.date) {
          return {
            ...a,
            status: "PRESENT" as const,
            lateMinutes: 0,
            firstIn: reg.missingPunchType === "IN" || reg.missingPunchType === "BOTH" ? reg.requestedTime : a.firstIn,
            lastOut: reg.missingPunchType === "OUT" ? reg.requestedTime : a.lastOut,
          };
        }
        return a;
      });
      storage.set(STORAGE_KEYS.ATTENDANCE, updatedAtt);
      setAttendance(updatedAtt);

      toast.success("Attendance regularization approved.");
    },
    [regularizations, attendance, user, toast]
  );

  const rejectRegularization = useCallback(
    (id: string, comment?: string) => {
      const reg = regularizations.find((r) => r.id === id);
      if (!reg) return;

      // Self-decision policy guard
      if (reg.employeeId === user?.employeeId || reg.employeeId === user?.id) {
        toast.error("Compliance Violation: You cannot take administrative action on your own regularization request.");
        return;
      }

      const updated = regularizations.map((r) =>
        r.id === id ? { ...r, status: "REJECTED" as const, comments: comment } : r
      );
      storage.set(STORAGE_KEYS.REGULARIZATIONS, updated);
      setRegularizations(updated);
      toast.info("Regularization rejected.");
    },
    [regularizations, user, toast]
  );

  // --- WEB PUNCH IN / OUT ---
  const punchAttendance = useCallback(
    (employeeId: string, type: "IN" | "OUT") => {
      const todayStr = "2026-11-20";
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      const existingRecord = attendance.find((a) => a.employeeId === employeeId && a.date === todayStr);

      if (existingRecord) {
        const updatedRecord: AttendanceRecord = {
          ...existingRecord,
          firstIn: type === "IN" ? timeStr : existingRecord.firstIn || timeStr,
          lastOut: type === "OUT" ? timeStr : existingRecord.lastOut,
          status: "PRESENT",
          punches: [
            ...existingRecord.punches,
            {
              id: `p-${Date.now()}`,
              time: timeStr,
              type,
              source: "WEB",
              location: "Web Portal Self Punch",
            },
          ],
        };
        const updated = attendance.map((a) =>
          a.employeeId === employeeId && a.date === todayStr ? updatedRecord : a
        );
        storage.set(STORAGE_KEYS.ATTENDANCE, updated);
        setAttendance(updated);
      } else {
        const newRecord: AttendanceRecord = {
          id: `att-${todayStr}-${employeeId}`,
          employeeId,
          date: todayStr,
          shiftId: "shift-gen",
          firstIn: type === "IN" ? timeStr : null,
          lastOut: type === "OUT" ? timeStr : null,
          workingHours: 0,
          lateMinutes: 0,
          status: "PRESENT",
          punches: [
            {
              id: `p-${Date.now()}`,
              time: timeStr,
              type,
              source: "WEB",
              location: "Web Portal Self Punch",
            },
          ],
        };
        const updated = [newRecord, ...attendance];
        storage.set(STORAGE_KEYS.ATTENDANCE, updated);
        setAttendance(updated);
      }

      recordAuditLog("Web Punch Registered", "ATTENDANCE", `Punch-${type} recorded at ${timeStr} for ${employeeId}.`, user || undefined);
      toast.success(`Punch-${type} successful at ${timeStr}!`);
    },
    [attendance, user, toast]
  );

  // --- PAYROLL RUN WORKFLOW ---
  const processPayrollRun = useCallback(
    (month: string, employeeIds: string[]) => {
      const monthName = month === "2026-11" ? "November 2026" : month === "2026-10" ? "October 2026" : "September 2026";
      const newPayrollRecords: PayrollRecord[] = employeeIds.map((empId) => {
        const emp = employees.find((e) => e.id === empId);
        const comp = calculateSalaryComponents(emp?.monthlyCtc || 100000);
        return {
          id: `pay-${month}-${empId}`,
          month,
          monthName,
          employeeId: empId,
          workingDaysInMonth: 22,
          presentDays: 22,
          paidLeaveDays: 0,
          lopDays: 0,
          grossSalary: comp.grossEarnings,
          totalDeductions: comp.totalDeductions,
          netSalary: comp.netSalary,
          pfDeduction: comp.pfEmployee,
          esicDeduction: comp.esicEmployee,
          ptDeduction: comp.professionalTax,
          tdsDeduction: comp.tdsMonthly,
          lopDeduction: 0,
          status: "PROCESSED",
          processedDate: "2026-11-20",
          paymentMode: "BANK_TRANSFER",
          transactionRef: `CMS-HDFC-NOV-${empId.replace("EMP-", "")}`,
        };
      });

      // Filter out existing records for this month and append new ones
      const existingFiltered = payroll.filter((p) => p.month !== month);
      const updatedPayroll = [...newPayrollRecords, ...existingFiltered];
      storage.set(STORAGE_KEYS.PAYROLL, updatedPayroll);
      setPayroll(updatedPayroll);

      // Generate payslips
      const newPayslips: Payslip[] = newPayrollRecords.map((p) => ({
        id: `ps-${p.id}`,
        payrollRecordId: p.id,
        employeeId: p.employeeId,
        month: monthName.split(" ")[0],
        year: 2026,
        issueDate: "2026-11-20",
      }));
      const existingPayslipsFiltered = payslips.filter((ps) => !ps.payrollRecordId.startsWith(`pay-${month}`));
      const updatedPayslips = [...newPayslips, ...existingPayslipsFiltered];
      storage.set(STORAGE_KEYS.PAYSLIPS, updatedPayslips);
      setPayslips(updatedPayslips);

      recordAuditLog(
        "Monthly Payroll Disbursed",
        "PAYROLL",
        `Processed and finalized ${monthName} payroll for ${employeeIds.length} employees.`,
        user || undefined
      );
      toast.success(`Payroll for ${monthName} processed successfully for ${employeeIds.length} employees!`);
    },
    [employees, payroll, payslips, user, toast]
  );

  // --- LEAVE POLICIES ---
  const updateLeavePolicy = useCallback((id: string, updates: Partial<LeaveType>) => {
    const updated = leaveTypes.map((lt) => (lt.id === id ? { ...lt, ...updates } : lt));
    storage.set(STORAGE_KEYS.LEAVE_TYPES, updated);
    setLeaveTypes(updated);
    toast.success("Leave policy configuration saved.");
  }, [leaveTypes, toast]);

  // --- SETTINGS ---
  const updateSettings = useCallback((updates: Partial<CompanySettings>) => {
    const updated = { ...settings, ...updates };
    storage.set(STORAGE_KEYS.SETTINGS, updated);
    setSettings(updated);
    recordAuditLog("Company Settings Modified", "SETTINGS", "Updated organizational parameters.", user || undefined);
    toast.success("Company settings updated successfully.");
  }, [settings, user, toast]);

  // --- NOTIFICATIONS ---
  const markNotificationRead = useCallback((id: string) => {
    const updated = notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n));
    storage.set(STORAGE_KEYS.NOTIFICATIONS, updated);
    setNotifications(updated);
  }, [notifications]);

  const markAllNotificationsRead = useCallback(() => {
    const updated = notifications.map((n) => ({ ...n, isRead: true }));
    storage.set(STORAGE_KEYS.NOTIFICATIONS, updated);
    setNotifications(updated);
    toast.info("All notifications marked as read.");
  }, [notifications, toast]);

  // --- DOCUMENTS ---
  const uploadDocument = useCallback((doc: Omit<EmployeeDocument, "id" | "uploadDate">, options?: { silent?: boolean }) => {
    const newDoc: EmployeeDocument = {
      ...doc,
      id: `doc-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      uploadDate: new Date().toISOString().split("T")[0],
    };
    setDocuments((prevDocs) => {
      const updated = [newDoc, ...prevDocs];
      storage.set(STORAGE_KEYS.DOCUMENTS, updated);
      return updated;
    });
    if (!options?.silent) {
      toast.success(`Document "${newDoc.title}" uploaded.`);
    }
  }, [toast]);

  const uploadBatchDocuments = useCallback((docs: Omit<EmployeeDocument, "id" | "uploadDate">[]) => {
    if (!docs || docs.length === 0) return;
    const now = Date.now();
    const newDocs: EmployeeDocument[] = docs.map((doc, idx) => ({
      ...doc,
      id: `doc-${now}-${idx}-${Math.random().toString(36).substr(2, 5)}`,
      uploadDate: new Date().toISOString().split("T")[0],
    }));
    setDocuments((prevDocs) => {
      const updated = [...newDocs, ...prevDocs];
      storage.set(STORAGE_KEYS.DOCUMENTS, updated);
      return updated;
    });
  }, []);

  // --- RECRUITMENT & ATS ACTIONS ---
  const addJob = useCallback((jobData: Omit<JobPosting, "id" | "postedDate" | "applicantsCount">): JobPosting => {
    const newJob: JobPosting = {
      ...jobData,
      id: `job-${Date.now()}`,
      postedDate: new Date().toISOString().split("T")[0],
      applicantsCount: 0,
    };
    const updated = [newJob, ...jobs];
    storage.set(STORAGE_KEYS.JOBS, updated);
    setJobs(updated);
    toast.success(`Job requisition "${newJob.title}" created.`);
    recordAuditLog(`Job Requisition Created: ${newJob.title}`, "SYSTEM", `Openings: ${newJob.openingsCount}`, user || undefined);
    return newJob;
  }, [jobs, user, toast]);

  const updateJobStatus = useCallback((id: string, status: JobPosting["status"]) => {
    const updated = jobs.map((j) => (j.id === id ? { ...j, status } : j));
    storage.set(STORAGE_KEYS.JOBS, updated);
    setJobs(updated);
    toast.info(`Job status updated to ${status}.`);
  }, [jobs, toast]);

  const addCandidate = useCallback((candidateData: Omit<Candidate, "id" | "appliedDate">): Candidate => {
    const newCandidate: Candidate = {
      ...candidateData,
      id: `cand-${Date.now()}`,
      appliedDate: new Date().toISOString().split("T")[0],
    };
    const updated = [newCandidate, ...candidates];
    storage.set(STORAGE_KEYS.CANDIDATES, updated);
    setCandidates(updated);
    // increment job applicants count
    const updatedJobs = jobs.map((j) => (j.id === newCandidate.jobId ? { ...j, applicantsCount: j.applicantsCount + 1 } : j));
    storage.set(STORAGE_KEYS.JOBS, updatedJobs);
    setJobs(updatedJobs);
    toast.success(`Candidate "${newCandidate.fullName}" added to pipeline.`);
    return newCandidate;
  }, [candidates, jobs, toast]);

  const updateCandidateStage = useCallback((id: string, stage: Candidate["stage"]) => {
    const cand = candidates.find((c) => c.id === id);
    const updated = candidates.map((c) => (c.id === id ? { ...c, stage } : c));
    storage.set(STORAGE_KEYS.CANDIDATES, updated);
    setCandidates(updated);
    toast.success(`Candidate ${cand?.fullName || ""} moved to stage: ${stage}.`);
    recordAuditLog(`Candidate Stage Updated`, "EMPLOYEE", `${cand?.fullName} -> ${stage}`, user || undefined);
  }, [candidates, user, toast]);

  // --- ASSET MANAGEMENT ACTIONS ---
  const addAsset = useCallback((assetData: Omit<CompanyAsset, "id">): CompanyAsset => {
    const newAsset: CompanyAsset = {
      ...assetData,
      id: `ast-${Date.now()}`,
    };
    const updated = [newAsset, ...assets];
    storage.set(STORAGE_KEYS.ASSETS, updated);
    setAssets(updated);
    toast.success(`Asset "${newAsset.name}" [${newAsset.assetTag}] registered.`);
    recordAuditLog(`Asset Registered: ${newAsset.assetTag}`, "SETTINGS", newAsset.name, user || undefined);
    return newAsset;
  }, [assets, user, toast]);

  const allocateAsset = useCallback((assetId: string, employeeId: string, employeeName: string) => {
    const emp = employees.find((e) => e.id === employeeId);
    const updated = assets.map((a) => {
      if (a.id === assetId) {
        return {
          ...a,
          status: "ALLOCATED" as const,
          assignedToEmployeeId: employeeId,
          assignedToEmployeeName: employeeName,
          assignedDate: new Date().toISOString().split("T")[0],
          department: emp ? departments.find((d) => d.id === emp.departmentId)?.name : a.department,
        };
      }
      return a;
    });
    storage.set(STORAGE_KEYS.ASSETS, updated);
    setAssets(updated);
    toast.success(`Asset allocated to ${employeeName}.`);
    recordAuditLog(`Asset Allocated`, "EMPLOYEE", `Asset ID ${assetId} assigned to ${employeeName}`, user || undefined);
  }, [assets, employees, departments, user, toast]);

  const returnAsset = useCallback((assetId: string) => {
    const targetAsset = assets.find((a) => a.id === assetId);
    const updated = assets.map((a) => {
      if (a.id === assetId) {
        return {
          ...a,
          status: "AVAILABLE" as const,
          assignedToEmployeeId: undefined,
          assignedToEmployeeName: undefined,
          assignedDate: undefined,
        };
      }
      return a;
    });
    storage.set(STORAGE_KEYS.ASSETS, updated);
    setAssets(updated);
    toast.info(`Asset ${targetAsset?.assetTag || ""} checked back into available stock.`);
    recordAuditLog(`Asset Returned`, "SYSTEM", `Asset ${targetAsset?.assetTag} returned to IT Stock`, user || undefined);
  }, [assets, user, toast]);

  // --- PERFORMANCE & OKRs ACTIONS ---
  const addGoal = useCallback((goalData: Omit<PerformanceGoal, "id">): PerformanceGoal => {
    const newGoal: PerformanceGoal = {
      ...goalData,
      id: `goal-${Date.now()}`,
    };
    const updated = [newGoal, ...performanceGoals];
    storage.set(STORAGE_KEYS.GOALS, updated);
    setPerformanceGoals(updated);
    toast.success(`Objective / OKR "${newGoal.title}" created.`);
    return newGoal;
  }, [performanceGoals, toast]);

  const updateGoalProgress = useCallback((id: string, progress: number) => {
    const safeProgress = Math.min(100, Math.max(0, progress));
    const updated = performanceGoals.map((g) => {
      if (g.id === id) {
        const status = safeProgress === 100 ? ("COMPLETED" as const) : safeProgress > 0 ? ("IN_PROGRESS" as const) : ("NOT_STARTED" as const);
        return { ...g, progressPercent: safeProgress, status };
      }
      return g;
    });
    storage.set(STORAGE_KEYS.GOALS, updated);
    setPerformanceGoals(updated);
    toast.info(`Goal progress updated to ${safeProgress}%.`);
  }, [performanceGoals, toast]);

  const submitAppraisalReview = useCallback((reviewId: string, managerRating: number, feedback: string) => {
    const updated = appraisalReviews.map((r) => {
      if (r.id === reviewId) {
        return {
          ...r,
          managerRating,
          feedback,
          status: "COMPLETED" as const,
          submittedDate: new Date().toISOString().split("T")[0],
        };
      }
      return r;
    });
    storage.set(STORAGE_KEYS.APPRAISALS, updated);
    setAppraisalReviews(updated);
    toast.success("Manager appraisal review successfully submitted.");
    recordAuditLog(`Appraisal Review Submitted`, "EMPLOYEE", `Review ID: ${reviewId}, Rating: ${managerRating}★`, user || undefined);
  }, [appraisalReviews, user, toast]);

  // --- DYNAMIC ONBOARDING ENGINE METHODS ---
  const getCandidateDossier = useCallback(
    (employeeId: string) => {
      return onboardingDossiers.find((d) => d.employeeId === employeeId);
    },
    [onboardingDossiers]
  );

  const saveOnboardingDraft = useCallback(
    (employeeId: string, formData: Record<string, any>, currentSectionId?: string) => {
      setOnboardingDossiers((prev) => {
        const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
        const now = new Date().toISOString();
        let nextDossiers: CandidateDossier[];

        if (existingIdx >= 0) {
          const current = prev[existingIdx];
          const updatedDossier: CandidateDossier = {
            ...current,
            formData: { ...current.formData, ...formData },
            currentSectionId: currentSectionId || current.currentSectionId,
            status: current.status === "NOT_STARTED" ? "IN_PROGRESS" : current.status,
            lastSavedAt: now,
          };
          nextDossiers = [...prev];
          nextDossiers[existingIdx] = updatedDossier;
        } else {
          const newDossier: CandidateDossier = {
            id: `dos-${Date.now()}`,
            employeeId,
            configId: onboardingConfig.id,
            configVersion: onboardingConfig.version,
            status: "IN_PROGRESS",
            currentSectionId,
            formData,
            uploadedDocuments: [],
            lastSavedAt: now,
          };
          nextDossiers = [...prev, newDossier];
        }

        storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
        return nextDossiers;
      });
    },
    [onboardingConfig]
  );

  const uploadCandidateDocument = useCallback(
    (employeeId: string, requirementId: string, fileData: { name: string; size: string; type: string; url?: string }) => {
      setOnboardingDossiers((prev) => {
        const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
        const now = new Date().toISOString();
        const newDoc: CandidateUploadedDoc = {
          id: `up-${Date.now()}`,
          requirementId,
          name: fileData.name,
          size: fileData.size,
          type: fileData.type,
          url: fileData.url,
          uploadedAt: now,
          status: "UPLOADED",
        };

        let nextDossiers: CandidateDossier[];
        if (existingIdx >= 0) {
          const current = prev[existingIdx];
          const filteredDocs = current.uploadedDocuments.filter((d) => d.requirementId !== requirementId);
          const updatedDossier: CandidateDossier = {
            ...current,
            uploadedDocuments: [...filteredDocs, newDoc],
            lastSavedAt: now,
          };
          nextDossiers = [...prev];
          nextDossiers[existingIdx] = updatedDossier;
        } else {
          const newDossier: CandidateDossier = {
            id: `dos-${Date.now()}`,
            employeeId,
            configId: onboardingConfig.id,
            configVersion: onboardingConfig.version,
            status: "IN_PROGRESS",
            formData: {},
            uploadedDocuments: [newDoc],
            lastSavedAt: now,
          };
          nextDossiers = [...prev, newDossier];
        }

        storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
        return nextDossiers;
      });
    },
    [onboardingConfig]
  );

  const removeCandidateDocument = useCallback(
    (employeeId: string, requirementId: string) => {
      setOnboardingDossiers((prev) => {
        const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
        if (existingIdx < 0) return prev;
        const current = prev[existingIdx];
        const nextDocs = current.uploadedDocuments.filter((d) => d.requirementId !== requirementId);
        const updatedDossier: CandidateDossier = {
          ...current,
          uploadedDocuments: nextDocs,
          lastSavedAt: new Date().toISOString(),
        };
        const nextDossiers = [...prev];
        nextDossiers[existingIdx] = updatedDossier;
        storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
        return nextDossiers;
      });
    },
    []
  );

  const submitOnboarding = useCallback(
    (employeeId: string, formData: Record<string, any>, uploadedDocs: CandidateUploadedDoc[]) => {
      const now = new Date().toISOString();
      setOnboardingDossiers((prev) => {
        const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
        let nextDossiers: CandidateDossier[];

        if (existingIdx >= 0) {
          const current = prev[existingIdx];
          const updatedDossier: CandidateDossier = {
            ...current,
            formData: { ...current.formData, ...formData },
            uploadedDocuments: uploadedDocs.length > 0 ? uploadedDocs : current.uploadedDocuments,
            status: "SUBMITTED",
            submittedAt: now,
            lastSavedAt: now,
          };
          nextDossiers = [...prev];
          nextDossiers[existingIdx] = updatedDossier;
        } else {
          const newDossier: CandidateDossier = {
            id: `dos-${Date.now()}`,
            employeeId,
            configId: onboardingConfig.id,
            configVersion: onboardingConfig.version,
            status: "SUBMITTED",
            formData,
            uploadedDocuments: uploadedDocs,
            submittedAt: now,
            lastSavedAt: now,
          };
          nextDossiers = [...prev, newDossier];
        }

        storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
        return nextDossiers;
      });

      // Update employee record with candidate submitted data so directory reflects it
      updateEmployee(employeeId, {
        firstName: formData.firstName || undefined,
        middleName: formData.middleName || undefined,
        lastName: formData.lastName || undefined,
        dob: formData.dob || undefined,
        gender: formData.gender || undefined,
        bloodGroup: formData.bloodGroup || undefined,
        maritalStatus: formData.maritalStatus || undefined,
        personalEmail: formData.personalEmail || undefined,
        phone: formData.personalMobile || undefined,
        presentAddress: formData.presentAddress || undefined,
        permanentAddress: formData.permanentAddress || undefined,
        familyDetails: {
          fathersName: formData.fathersName,
          mothersName: formData.mothersName,
          spouseName: formData.spouseName,
        },
        emergencyContactName: formData.emergencyContactName,
        emergencyContactRelation: formData.emergencyContactRelation,
        emergencyContactPhone: formData.emergencyContactPhone,
        nomineeName: formData.nomineeName,
        nomineeRelationship: formData.nomineeRelationship,
        educationDetails: formData.education || undefined,
        workExperienceDetails: formData.experience || undefined,
        bankName: formData.bankName,
        accountHolderName: formData.accountHolderName,
        accountNumber: formData.accountNumber,
        ifscCode: formData.ifscCode,
        pan: formData.pan,
        aadhaar: formData.aadhaar,
        uan: formData.uan,
        onboardingStatus: "SUBMITTED",
      });

      // Batch upload documents to central documents repository
      if (uploadedDocs.length > 0) {
        uploadBatchDocuments(
          uploadedDocs.map((doc) => ({
            employeeId,
            title: doc.name,
            category: "IDENTITY",
            fileSize: doc.size,
            fileType: doc.type,
          }))
        );
      }

      recordAuditLog("Onboarding Dossier Submitted", "EMPLOYEE", `Employee ID: ${employeeId}`, user || undefined);
      toast.success("Onboarding submitted successfully for HR verification.");
    },
    [onboardingConfig, updateEmployee, uploadBatchDocuments, user, toast]
  );

  const reviewOnboardingDossier = useCallback(
    (employeeId: string, action: "APPROVE" | "REQUEST_CHANGES" | "REJECT", notes?: string) => {
      const now = new Date().toISOString();
      setOnboardingDossiers((prev) => {
        const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
        if (existingIdx < 0) return prev;
        const current = prev[existingIdx];

        let newStatus: CandidateDossier["status"] = current.status;
        if (action === "APPROVE") newStatus = "APPROVED";
        else if (action === "REQUEST_CHANGES") newStatus = "CHANGES_REQUESTED";
        else if (action === "REJECT") newStatus = "REJECTED";

        const updatedDossier: CandidateDossier = {
          ...current,
          status: newStatus,
          reviewNotes: notes || current.reviewNotes,
          reviewedAt: now,
          reviewedBy: user?.name || "HR Admin",
          approvedAt: action === "APPROVE" ? now : current.approvedAt,
        };

        const nextDossiers = [...prev];
        nextDossiers[existingIdx] = updatedDossier;
        storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
        return nextDossiers;
      });

      if (action === "APPROVE") {
        updateEmployee(employeeId, {
          onboardingCompleted: true,
          onboardingStatus: "VERIFIED",
          status: "ACTIVE",
        });
        recordAuditLog("Onboarding Approved", "EMPLOYEE", `Employee ID: ${employeeId}`, user || undefined);
        toast.success("Candidate onboarding approved and employee activated.");
      } else if (action === "REQUEST_CHANGES") {
        updateEmployee(employeeId, {
          onboardingStatus: "IN_PROGRESS",
        });
        recordAuditLog("Onboarding Changes Requested", "EMPLOYEE", `Employee ID: ${employeeId}. Notes: ${notes || ""}`, user || undefined);
        toast.info("Changes requested. Candidate dossier returned with feedback.");
      } else if (action === "REJECT") {
        updateEmployee(employeeId, {
          status: "TERMINATED",
        });
        recordAuditLog("Onboarding Rejected", "EMPLOYEE", `Employee ID: ${employeeId}. Reason: ${notes || ""}`, user || undefined);
        toast.error("Candidate onboarding submission was rejected.");
      }
    },
    [user, updateEmployee, toast]
  );

  const updateOnboardingConfig = useCallback(
    (updates: Partial<OnboardingConfig>) => {
      setOnboardingConfig((prev) => {
        const updated = { ...prev, ...updates };
        storage.set(STORAGE_KEYS.ONBOARDING_CONFIG, updated);
        return updated;
      });
      toast.info("Onboarding configuration draft updated.");
    },
    [toast]
  );

  const publishOnboardingConfig = useCallback(() => {
    setOnboardingConfig((prev) => {
      const published: OnboardingConfig = {
        ...prev,
        version: (prev.version || 1) + 1,
        isPublished: true,
        publishedAt: new Date().toISOString(),
      };
      storage.set(STORAGE_KEYS.ONBOARDING_CONFIG, published);
      recordAuditLog("Onboarding Config Published", "SETTINGS", `Version ${published.version}`, user || undefined);
      toast.success(`Onboarding Configuration v${published.version} published successfully!`);
      return published;
    });
  }, [user, toast]);

  // --- PERFORMANCE & DYNAMIC APPRAISAL MODULE ---
  const createAppraisalCycle = useCallback((cycle: Omit<AppraisalCycle, "id" | "createdAt">) => {
    const newCycle: AppraisalCycle = {
      ...cycle,
      id: `cycle-${Date.now()}`,
      createdAt: new Date().toISOString().split("T")[0],
    };
    const updatedCycles = [newCycle, ...appraisalCycles];
    setAppraisalCycles(updatedCycles);
    storage.set("ga_hrms_appraisal_cycles", updatedCycles);

    const eligible = employees.filter((e) => {
      if (e.status !== "ACTIVE") return false;
      if (cycle.eligibleDepartmentIds.length > 0 && !cycle.eligibleDepartmentIds.includes(e.departmentId)) return false;
      if (cycle.eligibleBranchIds.length > 0 && !cycle.eligibleBranchIds.includes(e.branchId)) return false;
      return true;
    });

    const newRecords: EmployeeAppraisalRecord[] = eligible.map((emp) => {
      const steps = buildDynamicWorkflowSteps(emp, employees);
      const desig = designations.find((d) => d.id === emp.designationId);
      return {
        id: `apr-${newCycle.id}-${emp.id}`,
        cycleId: newCycle.id,
        employeeId: emp.id,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        departmentId: emp.departmentId,
        designationTitle: desig?.title || "Team Member",
        status: cycle.status === "ACTIVE" ? "SELF_ASSESSMENT_PENDING" : "NOT_STARTED",
        workflowSteps: steps,
        assessments: [],
        auditLogs: [
          {
            id: `aud-${Date.now()}-${emp.id}`,
            action: "Appraisal Record Initialized",
            actorName: "System",
            timestamp: new Date().toISOString(),
          },
        ],
      };
    });

    const updatedRecords = [...newRecords, ...employeeAppraisals];
    setEmployeeAppraisals(updatedRecords);
    storage.set("ga_hrms_employee_appraisals", updatedRecords);
    setDoc(doc(db, "appraisal_cycles", newCycle.id), newCycle).catch((err) =>
      console.warn("Firestore appraisal_cycles write failed:", err.message)
    );
    newRecords.forEach((rec) => {
      setDoc(doc(db, "employee_appraisals", rec.id), rec).catch((err) =>
        console.warn("Firestore employee_appraisals write failed:", err.message)
      );
    });
    toast?.success(`Appraisal cycle "${newCycle.name}" created with ${newRecords.length} employees.`);
    return newCycle;
  }, [appraisalCycles, employees, designations, employeeAppraisals, toast]);

  const updateCycleStatus = useCallback((cycleId: string, status: AppraisalCycleStatus) => {
    const updated = appraisalCycles.map((c) => (c.id === cycleId ? { ...c, status } : c));
    setAppraisalCycles(updated);
    storage.set("ga_hrms_appraisal_cycles", updated);
    setDoc(doc(db, "appraisal_cycles", cycleId), { status }, { merge: true }).catch((err) =>
      console.warn("Firestore appraisal_cycles status update failed:", err.message)
    );
    toast?.success(`Cycle status updated to ${status}`);
  }, [appraisalCycles, toast]);

  const assignEmployeeKra = useCallback((employeeId: string, cycleId: string, item: Omit<KraKpiItem, "id" | "assignedDate">) => {
    const newItem: KraKpiItem = {
      ...item,
      id: `kra-${Date.now()}`,
      assignedDate: new Date().toISOString().split("T")[0],
    };
    const existing = kraAssignments.find((k) => k.employeeId === employeeId && k.cycleId === cycleId);
    const targetDoc: EmployeeKraAssignment = existing
      ? { ...existing, items: [...existing.items, newItem] }
      : { id: `kra-assign-${Date.now()}`, employeeId, cycleId, items: [newItem] };
    const updated = existing
      ? kraAssignments.map((k) => (k.id === existing.id ? targetDoc : k))
      : [...kraAssignments, targetDoc];
    setKraAssignments(updated);
    storage.set("ga_hrms_kra_assignments", updated);
    setDoc(doc(db, "kra_assignments", targetDoc.id), targetDoc).catch((err) =>
      console.warn("Firestore kra_assignments write failed:", err.message)
    );
    toast?.success(`KRA "${item.kraTitle}" assigned.`);
  }, [kraAssignments, toast]);

  const submitAppraisalStep = useCallback((recordId: string, assessment: Omit<AppraisalAssessment, "id" | "submittedAt">) => {
    const now = new Date().toISOString();
    const updated = employeeAppraisals.map((rec) => {
      if (rec.id !== recordId) return rec;
      const newAssessment: AppraisalAssessment = {
        ...assessment,
        id: `asmt-${Date.now()}`,
        submittedAt: now,
      };
      const updatedSteps = rec.workflowSteps.map((s) => {
        if (s.stepOrder === assessment.stepOrder) return { ...s, status: "SUBMITTED" as const, submittedAt: now };
        if (s.stepOrder === assessment.stepOrder + 1) return { ...s, status: "ACTIVE" as const };
        return s;
      });
      const nextActive = updatedSteps.find((s) => s.status === "ACTIVE");
      return {
        ...rec,
        workflowSteps: updatedSteps,
        assessments: [...rec.assessments, newAssessment],
        status: getStatusForActiveStep(nextActive),
        auditLogs: [
          ...rec.auditLogs,
          { id: `aud-${Date.now()}`, action: `${assessment.levelLabel} Submitted`, actorName: assessment.reviewerName, timestamp: now },
        ],
      };
    });
    setEmployeeAppraisals(updated);
    storage.set("ga_hrms_employee_appraisals", updated);
    const updatedRec = updated.find((r) => r.id === recordId);
    if (updatedRec) {
      setDoc(doc(db, "employee_appraisals", recordId), updatedRec).catch((err) =>
        console.warn("Firestore employee_appraisals step write failed:", err.message)
      );
    }
    toast?.success(`${assessment.levelLabel} submitted successfully.`);
  }, [employeeAppraisals, toast]);

  const submitHrEvaluation = useCallback((recordId: string, evaluation: Omit<AppraisalHrEvaluation, "evaluatedAt">) => {
    const now = new Date().toISOString();
    const updated = employeeAppraisals.map((rec) => {
      if (rec.id !== recordId) return rec;
      const hrStep = rec.workflowSteps.find((s) => s.stageRole === "HR");
      const updatedSteps = rec.workflowSteps.map((s) => {
        if (s.stageRole === "HR") return { ...s, status: "SUBMITTED" as const, submittedAt: now };
        if (hrStep && s.stepOrder === hrStep.stepOrder + 1) return { ...s, status: "ACTIVE" as const };
        return s;
      });
      const nextActive = updatedSteps.find((s) => s.status === "ACTIVE");
      return {
        ...rec,
        workflowSteps: updatedSteps,
        hrEvaluation: { ...evaluation, evaluatedAt: now },
        status: getStatusForActiveStep(nextActive),
        auditLogs: [
          ...rec.auditLogs,
          { id: `aud-${Date.now()}`, action: "HR Evaluation Completed", actorName: evaluation.evaluatedBy, timestamp: now },
        ],
      };
    });
    setEmployeeAppraisals(updated);
    storage.set("ga_hrms_employee_appraisals", updated);
    const updatedRec = updated.find((r) => r.id === recordId);
    if (updatedRec) {
      setDoc(doc(db, "employee_appraisals", recordId), updatedRec).catch((err) =>
        console.warn("Firestore employee_appraisals HR eval write failed:", err.message)
      );
    }
    toast?.success("HR Evaluation saved and forwarded to Final Management.");
  }, [employeeAppraisals, toast]);

  const submitFinalDecision = useCallback((recordId: string, decision: Omit<AppraisalFinalDecision, "decidedAt">) => {
    const now = new Date().toISOString();
    const updated = employeeAppraisals.map((rec) => {
      if (rec.id !== recordId) return rec;
      const updatedSteps = rec.workflowSteps.map((s) =>
        s.stageRole === "MANAGEMENT"
          ? { ...s, status: (decision.decision === "APPROVED" ? "SUBMITTED" : "RETURNED") as any, submittedAt: now }
          : s
      );
      return {
        ...rec,
        workflowSteps: updatedSteps,
        finalDecision: { ...decision, decidedAt: now },
        status: decision.decision === "APPROVED" ? ("APPROVED" as const) : ("RETURNED" as const),
        auditLogs: [
          ...rec.auditLogs,
          { id: `aud-${Date.now()}`, action: `Management ${decision.decision}`, actorName: decision.decidedBy, timestamp: now },
        ],
      };
    });
    setEmployeeAppraisals(updated);
    storage.set("ga_hrms_employee_appraisals", updated);
    const updatedRec = updated.find((r) => r.id === recordId);
    if (updatedRec) {
      setDoc(doc(db, "employee_appraisals", recordId), updatedRec).catch((err) =>
        console.warn("Firestore employee_appraisals decision write failed:", err.message)
      );
    }
    toast?.success(`Appraisal ${decision.decision.toLowerCase()} by Management.`);
  }, [employeeAppraisals, toast]);

  const publishAppraisal = useCallback((recordId: string, actorName: string) => {
    const now = new Date().toISOString();
    const updated = employeeAppraisals.map((rec) => {
      if (rec.id !== recordId) return rec;
      return {
        ...rec,
        status: "PUBLISHED" as const,
        publishedAt: now,
        auditLogs: [
          ...rec.auditLogs,
          { id: `aud-${Date.now()}`, action: "Final Appraisal Published to Employee", actorName, timestamp: now },
        ],
      };
    });
    setEmployeeAppraisals(updated);
    storage.set("ga_hrms_employee_appraisals", updated);
    const updatedRec = updated.find((r) => r.id === recordId);
    if (updatedRec) {
      setDoc(doc(db, "employee_appraisals", recordId), updatedRec).catch((err) =>
        console.warn("Firestore employee_appraisals publish write failed:", err.message)
      );
    }
    toast?.success("Appraisal published — now visible in Employee Portal.");
  }, [employeeAppraisals, toast]);

  // --- RESET DEMO DATA ---
  const resetAllData = useCallback(() => {
    storage.clear();
    window.location.reload();
  }, []);

  const contextValue = useMemo(
    () => ({
      company,
      employees,
      departments,
      designations,
      branches,
      attendance,
      regularizations,
      leaveTypes,
      leaveRequests,
      holidays,
      shifts,
      salaryStructures,
      payroll,
      payslips,
      documents,
      notifications,
      auditLogs,
      settings,
      jobs,
      candidates,
      assets,
      performanceGoals,
      appraisalReviews,
      appraisalCycles,
      kraAssignments,
      employeeAppraisals,
      createAppraisalCycle,
      updateCycleStatus,
      assignEmployeeKra,
      submitAppraisalStep,
      submitHrEvaluation,
      submitFinalDecision,
      publishAppraisal,
      onboardingConfig,
      onboardingDossiers,
      getCandidateDossier,
      saveOnboardingDraft,
      submitOnboarding,
      reviewOnboardingDossier,
      updateOnboardingConfig,
      publishOnboardingConfig,
      uploadCandidateDocument,
      removeCandidateDocument,
      addEmployee,
      updateEmployee,
      deleteEmployee,
      updateCompany,
      addBranch,
      updateBranch,
      deleteBranch,
      transferBranchEmployees,
      addDepartment,
      updateDepartment,
      deleteDepartment,
      addShift,
      updateShift,
      applyLeave,
      approveLeave,
      rejectLeave,
      applyRegularization,
      approveRegularization,
      rejectRegularization,
      punchAttendance,
      processPayrollRun,
      updateLeavePolicy,
      updateSettings,
      markNotificationRead,
      markAllNotificationsRead,
      uploadDocument,
      uploadBatchDocuments,
      resetAllData,
      addJob,
      updateJobStatus,
      addCandidate,
      updateCandidateStage,
      addAsset,
      allocateAsset,
      returnAsset,
      addGoal,
      updateGoalProgress,
      submitAppraisalReview,
    }),
    [
      company,
      employees,
      departments,
      designations,
      branches,
      attendance,
      regularizations,
      leaveTypes,
      leaveRequests,
      holidays,
      shifts,
      salaryStructures,
      payroll,
      payslips,
      documents,
      notifications,
      auditLogs,
      settings,
      jobs,
      candidates,
      assets,
      performanceGoals,
      appraisalReviews,
      appraisalCycles,
      kraAssignments,
      employeeAppraisals,
      createAppraisalCycle,
      updateCycleStatus,
      assignEmployeeKra,
      submitAppraisalStep,
      submitHrEvaluation,
      submitFinalDecision,
      publishAppraisal,
      onboardingConfig,
      onboardingDossiers,
      getCandidateDossier,
      saveOnboardingDraft,
      submitOnboarding,
      reviewOnboardingDossier,
      updateOnboardingConfig,
      publishOnboardingConfig,
      uploadCandidateDocument,
      removeCandidateDocument,
      addEmployee,
      updateEmployee,
      deleteEmployee,
      updateCompany,
      addBranch,
      updateBranch,
      deleteBranch,
      transferBranchEmployees,
      addDepartment,
      updateDepartment,
      deleteDepartment,
      addShift,
      updateShift,
      applyLeave,
      approveLeave,
      rejectLeave,
      applyRegularization,
      approveRegularization,
      rejectRegularization,
      punchAttendance,
      processPayrollRun,
      updateLeavePolicy,
      updateSettings,
      markNotificationRead,
      markAllNotificationsRead,
      uploadDocument,
      uploadBatchDocuments,
      resetAllData,
      addJob,
      updateJobStatus,
      addCandidate,
      updateCandidateStage,
      addAsset,
      allocateAsset,
      returnAsset,
      addGoal,
      updateGoalProgress,
      submitAppraisalReview,
    ]
  );

  return (
    <HrmsContext.Provider value={contextValue}>
      {children}
    </HrmsContext.Provider>
  );
};

export function useHrms() {
  const context = useContext(HrmsContext);
  if (!context) {
    throw new Error("useHrms must be used within an HrmsProvider");
  }
  return context;
}
