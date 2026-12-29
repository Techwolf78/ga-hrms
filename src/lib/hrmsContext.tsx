import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { getDayOfWeek } from "./holidayUtils";
import {
  Employee,
  Department,
  Designation,
  Branch,
  Company,
  AttendanceRecord,
  AttendanceRegularization,
  AttendanceStatus,
  GeoSelfiePunchInput,
  PunchLog,
  LeaveType,
  LeaveBalance,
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
  KraTemplate,
  KraAssignmentStatus,
  AppraisalCycle,
  AppraisalCycleStatus,
  EmployeeKraAssignment,
  KraKpiItem,
  EmployeeAppraisalRecord,
  AppraisalAssessment,
  AppraisalMeetingDetails,
  AppraisalHrEvaluation,
  AppraisalFinalDecision,
  OnboardingConfig,
  CandidateDossier,
  CandidateUploadedDoc,
  SelfAssessmentFormResponse,
} from "../types/hrms";
import { storage, STORAGE_KEYS } from "./storage";
import { getStatusForActiveStep } from "./appraisalEngine";
import { apiRequest, getAuthToken } from "./apiClient";
import { useAuth } from "./authContext";
import { useToast } from "./toastContext";
import { calculateHours, calculateSalaryComponents, getLocalDateStr, getLocalTimeStr, recordAuditLog } from "./utils";

interface StoredGeoSelfiePunch {
  employeeId: string;
  date: string;
  shiftId: string;
  punch: PunchLog;
}

interface RegularizationSnapshot {
  originalFirstIn: string | null;
  originalLastOut: string | null;
  originalStatus: AttendanceStatus;
}

function getRegSnapshotMap(): Record<string, RegularizationSnapshot> {
  return storage.get<Record<string, RegularizationSnapshot>>(
    STORAGE_KEYS.REGULARIZATION_SNAPSHOTS,
    {}
  );
}

function saveRegSnapshot(
  regId: string,
  employeeId: string,
  date: string,
  snapshot: RegularizationSnapshot
): void {
  const map = getRegSnapshotMap();
  const next = {
    ...map,
    [regId]: snapshot,
  };
  const dateKey = `${employeeId}::${date}`;
  if (!next[dateKey]) {
    next[dateKey] = snapshot;
  }
  storage.set(STORAGE_KEYS.REGULARIZATION_SNAPSHOTS, next);
}

function mergeRegSnapshots(
  regs: AttendanceRegularization[]
): AttendanceRegularization[] {
  const map = getRegSnapshotMap();
  return regs.map((reg) => {
    if (reg.originalStatus !== undefined) return reg;
    const snap = map[reg.id] || map[`${reg.employeeId}::${reg.date}`];
    if (!snap) return reg;
    return {
      ...reg,
      originalFirstIn: snap.originalFirstIn,
      originalLastOut: snap.originalLastOut,
      originalStatus: snap.originalStatus,
    };
  });
}

function timeStrToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function applyGeoSelfieEntry(
  records: AttendanceRecord[],
  employees: Employee[],
  shifts: Shift[],
  entry: StoredGeoSelfiePunch
): AttendanceRecord[] {
  const emp = employees.find(
    (e) => e.id === entry.employeeId || e.employeeCode === entry.employeeId
  );
  const resolvedEmpId = emp?.id || entry.employeeId;
  const shift = shifts.find((s) => s.id === (emp?.shiftId || entry.shiftId)) || shifts[0];
  const shiftStart = shift?.startTime || "09:30";
  const graceMinutes = shift?.graceMinutes ?? 5;
  const halfDayThreshold = shift?.halfDayThresholdHours ?? 4.5;

  const existing = records.find(
    (a) => a.employeeId === resolvedEmpId && a.date === entry.date
  );
  const punchList = existing ? [...existing.punches] : [];
  if (!punchList.some((p) => p.id === entry.punch.id)) {
    punchList.push(entry.punch);
  }

  const inPunches = punchList.filter((p) => p.type === "IN").map((p) => p.time).sort();
  const outPunches = punchList.filter((p) => p.type === "OUT").map((p) => p.time).sort();
  const firstIn = inPunches[0] ?? existing?.firstIn ?? (entry.punch.type === "IN" ? entry.punch.time : null);
  const fallbackLastOut =
    outPunches.length === 0 && inPunches.length > 1 && inPunches[inPunches.length - 1] !== firstIn
      ? inPunches[inPunches.length - 1]
      : null;
  const lastOut = outPunches[outPunches.length - 1] ?? existing?.lastOut ?? (entry.punch.type === "OUT" ? entry.punch.time : fallbackLastOut);

  const workingHours = firstIn && lastOut ? calculateHours(firstIn, lastOut) : existing?.workingHours || 0;

  let lateMinutes = existing?.lateMinutes || 0;
  if (firstIn) {
    const diff = timeStrToMinutes(firstIn) - timeStrToMinutes(shiftStart);
    lateMinutes = diff > graceMinutes ? diff : 0;
  }

  let status: AttendanceStatus = "PRESENT";
  if (firstIn && lastOut && workingHours > 0 && workingHours < halfDayThreshold) {
    status = "HALF_DAY";
  } else if (lateMinutes > 0) {
    status = "LATE";
  }

  const updatedRecord: AttendanceRecord = existing
    ? {
        ...existing,
        shiftId: shift?.id || existing.shiftId || entry.shiftId,
        firstIn,
        lastOut,
        workingHours,
        lateMinutes,
        status,
        punches: punchList,
      }
    : {
        id: `att-${entry.date}-${resolvedEmpId}`,
        employeeId: resolvedEmpId,
        date: entry.date,
        shiftId: shift?.id || entry.shiftId || "shift-gen",
        firstIn,
        lastOut,
        workingHours,
        lateMinutes,
        status,
        punches: punchList,
      };

  return existing
    ? records.map((a) =>
        a.employeeId === resolvedEmpId && a.date === entry.date ? updatedRecord : a
      )
    : [updatedRecord, ...records];
}

function mergeGeoSelfieEntries(
  baseRecords: AttendanceRecord[],
  employees: Employee[],
  shifts: Shift[],
  entries: StoredGeoSelfiePunch[]
): AttendanceRecord[] {
  return entries.reduce(
    (acc, entry) => applyGeoSelfieEntry(acc, employees, shifts, entry),
    baseRecords
  );
}

export interface EmailDeliveryStatus {
  sent: boolean;
  mode: "outlook" | "smtp" | "ethereal" | "skipped" | "error";
  recipient: string;
  sender?: string;
  messageId?: string;
  previewUrl?: string;
  reason?: string;
}

interface HrmsContextType {
  // State
  company: Company;
  employees: Employee[];
  departments: Department[];
  designations: Designation[];
  branches: Branch[];
  attendance: AttendanceRecord[];
  isAttendanceLoading: boolean;
  isHydrating: boolean;
  regularizations: AttendanceRegularization[];
  leaveTypes: LeaveType[];
  leaveBalances: LeaveBalance[];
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
  kraTemplates: KraTemplate[];
  appraisalCycles: AppraisalCycle[];
  kraAssignments: EmployeeKraAssignment[];
  employeeAppraisals: EmployeeAppraisalRecord[];

  // Performance & Appraisal Module Actions
  createKraTemplate: (template: Omit<KraTemplate, "id" | "createdAt" | "updatedAt">) => Promise<KraTemplate | null>;
  updateKraTemplate: (id: string, updates: Partial<KraTemplate>) => Promise<KraTemplate | null>;
  duplicateKraTemplate: (id: string) => Promise<KraTemplate | null>;
  deleteKraTemplate: (id: string) => Promise<boolean>;
  createAppraisalCycle: (cycle: Omit<AppraisalCycle, "id" | "createdAt">) => AppraisalCycle;
  updateCycleStatus: (cycleId: string, status: AppraisalCycleStatus) => Promise<void>;
  assignEmployeeKra: (employeeId: string, cycleId: string, item: Omit<KraKpiItem, "id" | "assignedDate">) => void;
  saveKraAssignment: (payload: {
    employeeId: string;
    cycleId: string;
    items: KraKpiItem[];
    status: KraAssignmentStatus;
    templateId?: string | null;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
  }) => Promise<boolean>;
  reviseKraAssignment: (payload: {
    employeeId: string;
    cycleId: string;
    items: KraKpiItem[];
    reason: string;
    publish?: boolean;
  }) => Promise<boolean>;
  acknowledgeKraAssignment: (cycleId: string) => Promise<boolean>;
  clarifyKraAssignment: (cycleId: string, note: string) => Promise<boolean>;
  submitAppraisalStep: (recordId: string, assessment: Omit<AppraisalAssessment, "id" | "submittedAt">) => Promise<boolean>;
  saveSelfAssessmentDraft: (recordId: string, draft: SelfAssessmentFormResponse) => Promise<void>;
  reopenSelfAssessment: (recordId: string, actorName: string, reason?: string, targetStepOrder?: number) => Promise<boolean>;
  saveMeetingDetails: (recordId: string, details: Partial<AppraisalMeetingDetails> & { actorName?: string }) => Promise<boolean>;
  submitHrEvaluation: (recordId: string, evaluation: Omit<AppraisalHrEvaluation, "evaluatedAt">) => void;
  submitFinalDecision: (recordId: string, decision: Omit<AppraisalFinalDecision, "decidedAt">) => void;
  publishAppraisal: (recordId: string, actorName: string) => void;

  // Actions
  addEmployee: (
    employee: Omit<Employee, "id"> & { temporaryPassword?: string; sendInviteEmail?: boolean; userRole?: string }
  ) => Promise<(Employee & { emailDelivery?: EmailDeliveryStatus; inviteUrl?: string; inviteExpiresAt?: string }) | null>;
  updateEmployee: (id: string, updates: Partial<Employee>) => void;
  confirmProbation: (id: string, confirmedBy?: string) => Promise<void>;
  updateEmployeeStatus: (id: string, status: Employee["status"], reason?: string) => Promise<boolean>;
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
  deleteShift: (id: string) => Promise<boolean>;

  addHoliday: (
    holiday: Omit<Holiday, "id" | "day" | "year" | "createdBy" | "updatedBy" | "createdAt" | "updatedAt">
  ) => Holiday | null;
  updateHoliday: (id: string, updates: Partial<Holiday>) => boolean;
  deleteHoliday: (id: string) => boolean;

  applyLeave: (
    request: Omit<LeaveRequest, "id" | "appliedDate" | "status"> & { attachmentUrl?: string }
  ) => Promise<void>;
  approveLeave: (id: string) => void;
  rejectLeave: (id: string, reason?: string) => void;

  applyRegularization: (reg: Omit<AttendanceRegularization, "id" | "appliedDate" | "status">) => Promise<void>;
  approveRegularization: (id: string) => void;
  rejectRegularization: (id: string, comment?: string) => void;

  punchAttendance: (employeeId: string, type: "IN" | "OUT") => void;
  punchGeoSelfieAttendance: (input: GeoSelfiePunchInput) => PunchLog;
  loadAttendanceMonth: (monthStr: string) => Promise<void>;
  refreshAttendance: () => Promise<void>;
  refreshLeaves: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshCoreData: () => Promise<void>;
  processPayrollRun: (month: string, employeeIds: string[]) => void;

  updateLeavePolicy: (id: string, updates: Partial<LeaveType>) => void;
  updateSettings: (updates: Partial<CompanySettings>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  uploadDocument: (doc: Omit<EmployeeDocument, "id" | "uploadDate">, options?: { silent?: boolean }) => void;
  uploadBatchDocuments: (docs: Omit<EmployeeDocument, "id" | "uploadDate">[]) => void;
  resetAllData: () => void;

  // New modules actions
  addJob: (job: Omit<JobPosting, "id" | "postedDate" | "applicantsCount">) => Promise<JobPosting | null>;
  updateJobStatus: (id: string, status: JobPosting["status"]) => Promise<boolean>;
  addCandidate: (candidate: Omit<Candidate, "id" | "appliedDate">) => Promise<Candidate | null>;
  updateCandidateStage: (id: string, stage: Candidate["stage"]) => Promise<boolean>;
  addAsset: (asset: Omit<CompanyAsset, "id">) => Promise<CompanyAsset | null>;
  allocateAsset: (assetId: string, employeeId: string, employeeName: string) => Promise<boolean>;
  returnAsset: (assetId: string) => Promise<boolean>;

  // Dynamic Onboarding Engine State & Actions
  onboardingConfig: OnboardingConfig;
  onboardingDossiers: CandidateDossier[];
  getCandidateDossier: (employeeId: string) => CandidateDossier | undefined;
  saveOnboardingDraft: (employeeId: string, formData: Record<string, any>, currentSectionId?: string) => Promise<boolean>;
  submitOnboarding: (employeeId: string, formData: Record<string, any>, uploadedDocs: CandidateUploadedDoc[]) => Promise<boolean>;
  reviewOnboardingDossier: (employeeId: string, action: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT', notes?: string) => Promise<boolean>;
  updateOnboardingConfig: (updates: Partial<OnboardingConfig>) => Promise<boolean>;
  publishOnboardingConfig: () => Promise<boolean>;
  uploadCandidateDocument: (
    employeeId: string,
    requirementId: string,
    fileData: { name: string; size: string; type: string; url?: string; dataUrl?: string }
  ) => Promise<boolean>;
  uploadEmployeeDocumentFile: (
    employeeId: string,
    payload: { title: string; category: EmployeeDocument["category"]; fileName: string; mimeType: string; dataUrl: string }
  ) => Promise<EmployeeDocument | null>;
  removeCandidateDocument: (employeeId: string, requirementId: string) => Promise<boolean>;
  sendEmployeeCredentials: (
    employeeId: string,
    emailType?: "work" | "personal" | "both",
    officialEmail?: string
  ) => Promise<boolean>;
  sendBulkCredentials: (mode?: 'pending' | 'all', employeeIds?: string[]) => Promise<boolean>;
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
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() => {
    const base = storage.get<AttendanceRecord[]>(STORAGE_KEYS.ATTENDANCE, []);
    const geoEntries = storage.get<StoredGeoSelfiePunch[]>(STORAGE_KEYS.GEO_SELFIE_PUNCHES, []);
    const cachedEmployees = storage.get<Employee[]>(STORAGE_KEYS.EMPLOYEES, []);
    const cachedShifts = storage.get<Shift[]>(STORAGE_KEYS.SHIFTS, []);
    return geoEntries.length > 0 ? mergeGeoSelfieEntries(base, cachedEmployees, cachedShifts, geoEntries) : base;
  });
  const [regularizations, setRegularizations] = useState<AttendanceRegularization[]>(() =>
    mergeRegSnapshots(storage.get(STORAGE_KEYS.REGULARIZATIONS, []))
  );
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>(() => storage.get(STORAGE_KEYS.LEAVE_TYPES, []));
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>(() =>
    storage.get<LeaveBalance[]>("ga_hrms_leave_balances", [])
  );
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => storage.get(STORAGE_KEYS.LEAVE_REQUESTS, []));
  const [isAttendanceLoading, setIsAttendanceLoading] = useState<boolean>(true);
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
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<CompanySettings>(() => storage.get(STORAGE_KEYS.SETTINGS, {} as CompanySettings));
  const [jobs, setJobs] = useState<JobPosting[]>(() => storage.get<JobPosting[]>(STORAGE_KEYS.JOBS, []));
  const [candidates, setCandidates] = useState<Candidate[]>(() => storage.get<Candidate[]>(STORAGE_KEYS.CANDIDATES, []));
  const [assets, setAssets] = useState<CompanyAsset[]>(() => storage.get<CompanyAsset[]>(STORAGE_KEYS.ASSETS, []));
  const [kraTemplates, setKraTemplates] = useState<KraTemplate[]>(() =>
    storage.get<KraTemplate[]>("ga_hrms_kra_templates", [])
  );

  const [appraisalCycles, setAppraisalCycles] = useState<AppraisalCycle[]>(() =>
    storage.get<AppraisalCycle[]>("ga_hrms_appraisal_cycles", [])
  );

  const [kraAssignments, setKraAssignments] = useState<EmployeeKraAssignment[]>(() =>
    storage.get<EmployeeKraAssignment[]>("ga_hrms_kra_assignments", [])
  );

  const [employeeAppraisals, setEmployeeAppraisals] = useState<EmployeeAppraisalRecord[]>(() =>
    storage.get<EmployeeAppraisalRecord[]>("ga_hrms_employee_appraisals", [])
  );
  const [isHydrating, setIsHydrating] = useState<boolean>(() =>
    Boolean(user?.id && getAuthToken())
  );

  const syncAttendanceData = useCallback(async (isCancelled?: () => boolean) => {
    if (!getAuthToken()) return;
    try {
      const [attData, orgData] = await Promise.all([
        apiRequest<{
          shifts: Shift[];
          attendanceRecords: AttendanceRecord[];
          regularizations: AttendanceRegularization[];
        }>("/attendance/bootstrap"),
        apiRequest<{ settings?: CompanySettings | null }>("/organization/bootstrap").catch(() => null),
      ]);
      if (isCancelled?.()) return;
      if (orgData?.settings) {
        setSettings(orgData.settings);
        storage.set(STORAGE_KEYS.SETTINGS, orgData.settings);
      }
      const geoEntries = storage.get<StoredGeoSelfiePunch[]>(STORAGE_KEYS.GEO_SELFIE_PUNCHES, []);
      const rawMerged = geoEntries.length > 0
        ? mergeGeoSelfieEntries(attData.attendanceRecords || [], storage.get<Employee[]>(STORAGE_KEYS.EMPLOYEES, []), attData.shifts || [], geoEntries)
        : (attData.attendanceRecords || []);
      const mergedAttendance = rawMerged.map((rec) => {
        if (rec.lastOut || !rec.punches || rec.punches.length < 2) return rec;
        const sortedTimes = rec.punches.map((p) => p.time).filter(Boolean).sort();
        const firstIn = rec.firstIn || sortedTimes[0] || null;
        const lastTime = sortedTimes[sortedTimes.length - 1] || null;
        if (!firstIn || !lastTime || lastTime === firstIn) return rec;
        const workingHours = calculateHours(firstIn, lastTime);
        return { ...rec, firstIn, lastOut: lastTime, workingHours };
      });
      const dedupedAttendance = Array.from(
        mergedAttendance
          .reduce((map, rec) => {
            const key = rec.employeeId && rec.date ? `${rec.employeeId}::${rec.date}` : rec.id;
            const existing = map.get(key);
            if (existing && existing.firstIn && existing.lastOut && (!rec.firstIn || !rec.lastOut)) {
              return map;
            }
            map.set(key, rec);
            return map;
          }, new Map<string, AttendanceRecord>())
          .values()
      );
      setShifts(attData.shifts || []);
      storage.set(STORAGE_KEYS.SHIFTS, attData.shifts || []);
      setAttendance(dedupedAttendance);
      storage.set(STORAGE_KEYS.ATTENDANCE, dedupedAttendance);
      const mergedRegs = mergeRegSnapshots(attData.regularizations || []);
      setRegularizations(mergedRegs);
      storage.set(STORAGE_KEYS.REGULARIZATIONS, mergedRegs);
    } catch {
      // Backend offline or unauthenticated
    } finally {
      if (!isCancelled?.()) setIsAttendanceLoading(false);
    }
  }, []);

  const syncLeavesData = useCallback(async (isCancelled?: () => boolean) => {
    if (!getAuthToken()) return;
    try {
      const leaveData = await apiRequest<{
        leaveTypes: LeaveType[];
        leaveBalances: LeaveBalance[];
        leaveRequests: LeaveRequest[];
        holidays: Holiday[];
      }>("/leaves/bootstrap");
      if (isCancelled?.()) return;
      setLeaveTypes(leaveData.leaveTypes || []);
      storage.set(STORAGE_KEYS.LEAVE_TYPES, leaveData.leaveTypes || []);
      setLeaveBalances(leaveData.leaveBalances || []);
      storage.set("ga_hrms_leave_balances", leaveData.leaveBalances || []);
      setLeaveRequests(leaveData.leaveRequests || []);
      storage.set(STORAGE_KEYS.LEAVE_REQUESTS, leaveData.leaveRequests || []);
      setHolidays(leaveData.holidays || []);
      storage.set(STORAGE_KEYS.HOLIDAYS, leaveData.holidays || []);
    } catch {
      // Backend offline or unauthenticated
    }
  }, []);

  const syncNotificationsData = useCallback(async (isCancelled?: () => boolean) => {
    if (!getAuthToken()) return;
    try {
      const notifs = await apiRequest<NotificationItem[]>("/system/notifications");
      if (isCancelled?.()) return;
      setNotifications(notifs || []);
      storage.set(STORAGE_KEYS.NOTIFICATIONS, notifs || []);
    } catch {
      // Backend offline or unauthenticated
    }
  }, []);

  const refreshAttendance = useCallback(() => syncAttendanceData(), [syncAttendanceData]);
  const refreshLeaves = useCallback(() => syncLeavesData(), [syncLeavesData]);
  const refreshNotifications = useCallback(() => syncNotificationsData(), [syncNotificationsData]);
  const refreshCoreData = useCallback(async () => {
    await Promise.allSettled([
      syncAttendanceData(),
      syncLeavesData(),
      syncNotificationsData(),
    ]);
  }, [syncAttendanceData, syncLeavesData, syncNotificationsData]);

  // Hydrate organization, employees, onboarding & appraisal state from backend API when authenticated
  useEffect(() => {
    if (!user?.id || !getAuthToken()) {
      setEmployees([]);
      setOnboardingDossiers([]);
      setNotifications([]);
      setAuditLogs([]);
      setDocuments([]);
      setSalaryStructures([]);
      setPayroll([]);
      setPayslips([]);
      setAttendance([]);
      setRegularizations([]);
      setLeaveBalances([]);
      setLeaveRequests([]);
      setIsHydrating(false);
      return;
    }
    let cancelled = false;
    async function loadFromBackend() {
      setIsHydrating(true);
      const isHrOrAdmin = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

      const loadOrg = async () => {
        try {
          const org = await apiRequest<{
            company: Company | null;
            settings: CompanySettings | null;
            branches: Branch[];
            departments: Department[];
            designations: Designation[];
          }>("/organization/bootstrap");
          if (!cancelled && org) {
            if (org.company) {
              setCompany(org.company);
              storage.set(STORAGE_KEYS.COMPANY, org.company);
            }
            if (org.settings) {
              setSettings(org.settings);
              storage.set(STORAGE_KEYS.SETTINGS, org.settings);
            }
            if (org.branches) {
              setBranches(org.branches);
              storage.set(STORAGE_KEYS.BRANCHES, org.branches);
            }
            if (org.departments) {
              setDepartments(org.departments);
              storage.set(STORAGE_KEYS.DEPARTMENTS, org.departments);
            }
            if (org.designations) {
              setDesignations(org.designations);
              storage.set(STORAGE_KEYS.DESIGNATIONS, org.designations);
            }
          }
        } catch {
          // Backend offline or unauthenticated
        }
      };

      const loadEmployees = async () => {
        try {
          const [emps, docs] = await Promise.all([
            apiRequest<Employee[]>("/employees"),
            apiRequest<EmployeeDocument[]>("/employees/documents").catch(() => []),
          ]);
          if (!cancelled) {
            setEmployees(emps || []);
            storage.set(STORAGE_KEYS.EMPLOYEES, emps || []);
            setDocuments(docs || []);
            storage.set(STORAGE_KEYS.DOCUMENTS, docs || []);
          }
        } catch {
          // Backend offline or unauthenticated
        }
      };

      const loadOnboarding = async () => {
        try {
          const [onbConfig, onbDossiers] = await Promise.all([
            apiRequest<OnboardingConfig | null>("/onboarding/config"),
            isHrOrAdmin
              ? apiRequest<CandidateDossier[]>("/onboarding/dossiers").catch(() => [])
              : user?.employeeId
              ? apiRequest<CandidateDossier | null>(`/onboarding/dossiers/${user.employeeId}`)
                  .then((d) => (d ? [d] : []))
                  .catch(() => [])
              : Promise.resolve([]),
          ]);
          if (!cancelled) {
            if (onbConfig) {
              setOnboardingConfig(onbConfig);
              storage.set(STORAGE_KEYS.ONBOARDING_CONFIG, onbConfig);
            }
            setOnboardingDossiers(onbDossiers || []);
            storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, onbDossiers || []);
          }
        } catch {
          // Backend offline or unauthenticated
        }
      };

      const loadAttendanceAndLeaves = async () => {
        await Promise.allSettled([
          syncAttendanceData(() => cancelled),
          syncLeavesData(() => cancelled),
        ]);
      };

      const loadPayroll = async () => {
        try {
          const payData = await apiRequest<{
            salaryStructures: SalaryStructure[];
            payrollRecords: PayrollRecord[];
            payslips: Payslip[];
          }>("/payroll/bootstrap");
          if (!cancelled) {
            setSalaryStructures(payData.salaryStructures || []);
            storage.set(STORAGE_KEYS.SALARY_STRUCTURES, payData.salaryStructures || []);
            setPayroll(payData.payrollRecords || []);
            storage.set(STORAGE_KEYS.PAYROLL, payData.payrollRecords || []);
            setPayslips(payData.payslips || []);
            storage.set(STORAGE_KEYS.PAYSLIPS, payData.payslips || []);
          }
        } catch {
          // Backend offline or unauthenticated
        }
      };

      const loadSystem = async () => {
        try {
          await syncNotificationsData(() => cancelled);
          if (!cancelled) {
            storage.remove(STORAGE_KEYS.AUDIT_LOGS);
          }
        } catch {
          // Backend offline or unauthenticated
        }
      };

      const loadAppraisals = async () => {
        try {
          const [cycles, kras, records, templates] = await Promise.all([
            apiRequest<AppraisalCycle[]>("/appraisals/cycles"),
            apiRequest<EmployeeKraAssignment[]>("/appraisals/kra-assignments"),
            apiRequest<EmployeeAppraisalRecord[]>("/appraisals/records"),
            apiRequest<KraTemplate[]>("/appraisals/templates"),
          ]);
          if (cancelled) return;
          setAppraisalCycles(cycles || []);
          storage.set("ga_hrms_appraisal_cycles", cycles || []);
          setKraAssignments(kras || []);
          storage.set("ga_hrms_kra_assignments", kras || []);
          setEmployeeAppraisals(records || []);
          storage.set("ga_hrms_employee_appraisals", records || []);
          setKraTemplates(templates || []);
          storage.set("ga_hrms_kra_templates", templates || []);
        } catch {
          // Backend offline or not yet migrated; keep localStorage/seed fallback
        }
      };

      const loadRecruitmentAndAssets = async () => {
        try {
          const [loadedJobs, loadedCandidates, loadedAssets] = await Promise.all([
            apiRequest<JobPosting[]>("/recruitment/jobs").catch(() => null),
            isHrOrAdmin
              ? apiRequest<Candidate[]>("/recruitment/candidates").catch(() => null)
              : Promise.resolve([]),
            apiRequest<CompanyAsset[]>("/assets").catch(() => null),
          ]);
          if (cancelled) return;
          if (loadedJobs !== null) {
            setJobs(loadedJobs);
            storage.set(STORAGE_KEYS.JOBS, loadedJobs);
          }
          if (loadedCandidates !== null) {
            setCandidates(loadedCandidates);
            storage.set(STORAGE_KEYS.CANDIDATES, loadedCandidates);
          }
          if (loadedAssets !== null) {
            setAssets(loadedAssets);
            storage.set(STORAGE_KEYS.ASSETS, loadedAssets);
          }
        } catch {
          // Backend offline or unauthenticated
        }
      };

      try {
        await Promise.allSettled([
          loadOrg(),
          loadEmployees(),
          loadOnboarding(),
          loadAttendanceAndLeaves(),
          loadPayroll(),
          loadSystem(),
          loadAppraisals(),
          loadRecruitmentAndAssets(),
        ]);
      } finally {
        if (!cancelled) {
          setIsHydrating(false);
        }
      }
    }
    void loadFromBackend();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const [onboardingConfig, setOnboardingConfig] = useState<OnboardingConfig>(() => {
    const data = storage.get<OnboardingConfig | null>(STORAGE_KEYS.ONBOARDING_CONFIG, null);
    return (
      data && data.sections
        ? data
        : {
            id: "onb-cfg-1",
            tenantId: "comp-ga-01",
            title: "Employee Onboarding",
            version: 1,
            isPublished: false,
            sections: [],
          }
    );
  });
  const [onboardingDossiers, setOnboardingDossiers] = useState<CandidateDossier[]>(() =>
    storage.get<CandidateDossier[]>(STORAGE_KEYS.ONBOARDING_DOSSIERS, [])
  );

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
    if (!storage.get<OnboardingConfig | null>(STORAGE_KEYS.ONBOARDING_CONFIG, null)) {
      storage.set(STORAGE_KEYS.ONBOARDING_CONFIG, onboardingConfig);
    }
    if (storage.get<CandidateDossier[]>(STORAGE_KEYS.ONBOARDING_DOSSIERS, []).length === 0) {
      storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, onboardingDossiers);
    }
  }, [jobs, candidates, assets, onboardingConfig, onboardingDossiers]);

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
        case STORAGE_KEYS.SETTINGS: setSettings(value); break;
        case STORAGE_KEYS.JOBS: setJobs(value); break;
        case STORAGE_KEYS.CANDIDATES: setCandidates(value); break;
        case STORAGE_KEYS.ASSETS: setAssets(value); break;
        case "*":
          // Storage cleared
          window.location.reload();
          break;
      }
    });
    return unsubscribe;
  }, []);

  // --- EMPLOYEE CRUD ---
  const addEmployee = useCallback(async (
    data: Omit<Employee, "id"> & { temporaryPassword?: string; sendInviteEmail?: boolean; userRole?: string }
  ): Promise<(Employee & { emailDelivery?: EmailDeliveryStatus; inviteUrl?: string; inviteExpiresAt?: string }) | null> => {
    const { temporaryPassword, sendInviteEmail, ...employeeFields } = data;

    const normalizedGender =
      employeeFields.gender === "FEMALE" || employeeFields.gender === "OTHER"
        ? employeeFields.gender
        : employeeFields.gender === "MALE"
          ? "MALE"
          : employeeFields.gender
            ? "OTHER"
            : "MALE";

    try {
      const res = await apiRequest<{
        employee: Employee;
        loginProvisioned: boolean;
        inviteUrl?: string;
        inviteExpiresAt?: string;
        emailDelivery?: EmailDeliveryStatus;
      }>("/employees", {
        method: "POST",
        body: JSON.stringify({
          ...employeeFields,
          gender: normalizedGender,
          employeeCode: undefined,
          shiftId: employeeFields.shiftId || undefined,
          managerId: employeeFields.managerId || undefined,
          secondaryManagerId: employeeFields.secondaryManagerId || undefined,
          ...(temporaryPassword ? { temporaryPassword } : {}),
          ...(sendInviteEmail !== undefined ? { sendInviteEmail } : {}),
        }),
      });

      if (!res?.employee) {
        toast.error("Failed to create employee in backend.");
        return null;
      }

      const createdEmployee = res.employee;
      setEmployees((prev) => {
        const next = [createdEmployee, ...prev.filter((e) => e.id !== createdEmployee.id)];
        storage.set(STORAGE_KEYS.EMPLOYEES, next);
        return next;
      });

      // Auto-create local salary structure cache using real employee ID
      const comp = calculateSalaryComponents(createdEmployee.monthlyCtc);
      const newSalary: SalaryStructure = {
        employeeId: createdEmployee.id,
        monthlyCtc: createdEmployee.monthlyCtc,
        annualCtc: createdEmployee.annualCtc,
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
      setSalaryStructures((prev) => {
        const next = [...prev.filter((s) => s.employeeId !== createdEmployee.id), newSalary];
        storage.set(STORAGE_KEYS.SALARY_STRUCTURES, next);
        return next;
      });

      recordAuditLog(
        "Employee Onboarded",
        "EMPLOYEE",
        `New employee ${createdEmployee.firstName} ${createdEmployee.lastName} (${createdEmployee.employeeCode}) created with CTC ₹${(createdEmployee.annualCtc / 100000).toFixed(1)}L.`,
        user || undefined
      );
      toast.success(`Employee ${createdEmployee.firstName} ${createdEmployee.lastName} (${createdEmployee.employeeCode}) created!`);
      if (res.emailDelivery?.sent) {
        toast.info(
          res.emailDelivery.mode === "outlook"
            ? `Invite email sent via Outlook (${res.emailDelivery.sender || "connected"}) to ${res.emailDelivery.recipient}.`
            : res.emailDelivery.mode === "ethereal"
              ? `Test invite email sent to ${res.emailDelivery.recipient} (Ethereal preview ready).`
              : `Invite email sent to ${res.emailDelivery.recipient}.`
        );
      }
      return {
        ...createdEmployee,
        emailDelivery: res.emailDelivery,
        inviteUrl: res.inviteUrl,
        inviteExpiresAt: res.inviteExpiresAt,
      };
    } catch (err: any) {
      toast.error(err?.message || "Could not create employee in backend.");
      return null;
    }
  }, [user, toast]);

  const updateEmployee = useCallback((id: string, updates: Partial<Employee>) => {
    const cleanUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, v]) => v !== undefined)
    ) as Partial<Employee>;
    const previousEmp = employees.find((emp) => emp.id === id);
    const updated = employees.map((emp) =>
      emp.id === id ? { ...emp, ...cleanUpdates } : emp
    );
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
              annualCtc: updates.annualCtc ?? updates.monthlyCtc! * 12,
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
    void apiRequest<Employee>(`/employees/${id}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    })
      .then((saved) => {
        if (saved) {
          setEmployees((prev) => {
            const next = prev.map((emp) =>
              emp.id === id
                ? {
                    ...emp,
                    ...(saved.employeeCode ? { employeeCode: saved.employeeCode } : {}),
                    ...(saved.avatar !== undefined ? { avatar: saved.avatar ?? "" } : {}),
                  }
                : emp
            );
            storage.set(STORAGE_KEYS.EMPLOYEES, next);
            return next;
          });
        }
        toast.success("Employee profile updated successfully.");
      })
      .catch((err: any) => {
        if (previousEmp) {
          const rollbackFields: Partial<Employee> = {};
          for (const key of Object.keys(updates) as Array<keyof Employee>) {
            (rollbackFields as Record<string, unknown>)[key] = previousEmp[key];
          }
          setEmployees((prev) => {
            const next = prev.map((emp) =>
              emp.id === id ? { ...emp, ...rollbackFields } : emp
            );
            storage.set(STORAGE_KEYS.EMPLOYEES, next);
            return next;
          });
        }
        toast.error(err?.message || "Failed to save employee profile update.");
      });
  }, [employees, salaryStructures, user, toast]);

  const confirmProbation = useCallback(async (id: string, confirmedBy?: string) => {
    const nowIso = new Date().toISOString();
    const approver = confirmedBy || user?.name || "HR Admin";
    updateEmployee(id, {
      status: "ACTIVE",
      probationStatus: "CONFIRMED",
      confirmedAt: nowIso,
      confirmedBy: approver,
    });
    try {
      await apiRequest(`/employees/${id}/probation/confirm`, {
        method: "POST",
        body: JSON.stringify({ confirmedBy: approver }),
      });
    } catch {
      // Backend endpoint optional; optimistic state already applied
    }
    toast.success("Employee probation confirmed — status updated to Active.");
  }, [updateEmployee, user?.name, toast]);

  const updateEmployeeStatus = useCallback(async (id: string, status: Employee["status"], reason?: string): Promise<boolean> => {
    try {
      const saved = await apiRequest<Employee>(`/employees/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, reason }),
      });
      setEmployees((prev) => {
        const next = prev.map((e) => (e.id === id ? { ...e, status: saved.status } : e));
        storage.set(STORAGE_KEYS.EMPLOYEES, next);
        return next;
      });
      toast.success(`Employee status updated to ${status}.`);
      return true;
    } catch (err: any) {
      if (err && typeof err.status === "number" && (err.status === 400 || err.status === 403)) {
        toast.error(err.message || "Failed to update employee status.");
        return false;
      }
      setEmployees((prev) => {
        const next = prev.map((e) => (e.id === id ? { ...e, status } : e));
        storage.set(STORAGE_KEYS.EMPLOYEES, next);
        return next;
      });
      toast.success(`Employee status updated to ${status}.`);
      return true;
    }
  }, [toast]);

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
    void apiRequest(`/employees/${id}`, {
      method: "DELETE",
    }).catch((err: any) => {
      if (err && typeof err.status === "number" && err.status === 409) {
        toast.error(err.message || "Cannot delete employee with active direct reports.");
      }
    });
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

    void apiRequest<Department>("/organization/departments", {
      method: "POST",
      body: JSON.stringify(data),
    })
      .then((created) => {
        setDepartments((prev) => {
          const next = prev.map((d) => (d.id === newId ? created : d));
          storage.set(STORAGE_KEYS.DEPARTMENTS, next);
          return next;
        });
      })
      .catch(() => {});

    return newDept;
  }, [departments, user, toast]);

  const updateDepartment = useCallback((id: string, updates: Partial<Department>) => {
    void (async () => {
      try {
        await apiRequest(`/organization/departments/${id}`, {
          method: "PATCH",
          body: JSON.stringify(updates),
        });
        setDepartments((prev) => {
          const next = prev.map((d) => (d.id === id ? { ...d, ...updates } : d));
          storage.set(STORAGE_KEYS.DEPARTMENTS, next);
          return next;
        });
        toast.success("Department details updated.");
      } catch (err: any) {
        toast.error(err?.message || "Failed to update department.");
      }
    })();
  }, [toast]);

  const deleteDepartment = useCallback((id: string) => {
    const deptName = departments.find((d) => d.id === id)?.name || id;
    void (async () => {
      try {
        await apiRequest(`/organization/departments/${id}`, {
          method: "DELETE",
        });
        setDepartments((prev) => {
          const next = prev.filter((d) => d.id !== id);
          storage.set(STORAGE_KEYS.DEPARTMENTS, next);
          return next;
        });
        toast.info(`Department "${deptName}" removed.`);
      } catch (err: any) {
        toast.error(err?.message || `Failed to delete department "${deptName}".`);
      }
    })();
  }, [departments, toast]);

  // --- COMPANY & BRANCH CRUD ---
  const updateCompany = useCallback((updates: Partial<Company>) => {
    const updated = { ...company, ...updates };
    storage.set(STORAGE_KEYS.COMPANY, updated);
    setCompany(updated);
    recordAuditLog("Company Profile Updated", "SETTINGS", "Company details updated.", user || undefined);
    toast.success("Organization profile updated successfully.");
    void apiRequest("/organization/company", {
      method: "PATCH",
      body: JSON.stringify(updates),
    }).catch(() => {});
  }, [company, user, toast]);

  const addBranch = useCallback((data: Omit<Branch, "id" | "headCount">): Branch => {
    const newId = `branch-${Date.now()}`;
    const newBranch: Branch = { ...data, id: newId, headCount: 0 };
    const updated = [...branches, newBranch];
    storage.set(STORAGE_KEYS.BRANCHES, updated);
    setBranches(updated);
    recordAuditLog("Branch Created", "SETTINGS", `Branch "${newBranch.name}" created (${newBranch.city}).`, user || undefined);
    toast.success(`Branch "${newBranch.name}" created successfully.`);
    void apiRequest<Branch>("/organization/branches", {
      method: "POST",
      body: JSON.stringify(data),
    })
      .then((created) => {
        setBranches((prev) => {
          const next = prev.map((b) => (b.id === newId ? { ...created, headCount: 0 } : b));
          storage.set(STORAGE_KEYS.BRANCHES, next);
          return next;
        });
      })
      .catch(() => {});
    return newBranch;
  }, [branches, user, toast]);

  const updateBranch = useCallback((id: string, updates: Partial<Branch>) => {
    const updated = branches.map((b) => (b.id === id ? { ...b, ...updates } : b));
    storage.set(STORAGE_KEYS.BRANCHES, updated);
    setBranches(updated);
    recordAuditLog("Branch Updated", "SETTINGS", `Branch details updated.`, user || undefined);
    toast.success("Branch details updated successfully.");
    void apiRequest(`/organization/branches/${id}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    }).catch(() => {});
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
    void apiRequest(`/organization/branches/${id}`, {
      method: "DELETE",
    }).catch(() => {});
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
    void apiRequest(`/organization/branches/${fromBranchId}/transfer`, {
      method: "POST",
      body: JSON.stringify({ targetBranchId: toBranchId }),
    }).catch(() => {});
  }, [branches, employees, user, toast]);

  // --- HOLIDAYS ---
  const canManageHolidays = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

  const addHoliday = useCallback(
    (
      data: Omit<Holiday, "id" | "day" | "year" | "createdBy" | "updatedBy" | "createdAt" | "updatedAt">
    ): Holiday | null => {
      if (!canManageHolidays) {
        toast.error("You do not have permission to create holidays.");
        return null;
      }
      const trimmedName = data.name.trim();
      if (!trimmedName || !data.date || data.applicableBranchIds.length === 0) {
        toast.error("Holiday name, date, and at least one applicable location are required.");
        return null;
      }
      const duplicate = holidays.find(
        (h) =>
          h.date === data.date &&
          h.applicableBranchIds.some((bId) => data.applicableBranchIds.includes(bId))
      );
      if (duplicate) {
        toast.error(
          `A holiday ("${duplicate.name}") already exists on ${data.date} for one or more selected locations.`
        );
        return null;
      }

      const now = new Date().toISOString();
      const actor = user?.name || user?.email || "System";
      const newHoliday: Holiday = {
        ...data,
        name: trimmedName,
        id: `hol-${Date.now()}`,
        day: getDayOfWeek(data.date),
        year: Number(data.date.slice(0, 4)) || new Date().getFullYear(),
        status: data.status ?? "PUBLISHED",
        createdBy: actor,
        updatedBy: actor,
        createdAt: now,
        updatedAt: now,
      };
      const updated = [...holidays, newHoliday].sort((a, b) => a.date.localeCompare(b.date));
      storage.set(STORAGE_KEYS.HOLIDAYS, updated);
      setHolidays(updated);
      recordAuditLog(
        "Holiday Created",
        "SETTINGS",
        `Holiday "${newHoliday.name}" (${newHoliday.date}, ${newHoliday.status}) created for ${newHoliday.applicableBranchIds.length} location(s).`,
        user || undefined
      );
      toast.success(`Holiday "${newHoliday.name}" created.`);
      void apiRequest<Holiday>("/leaves/holidays", {
        method: "POST",
        body: JSON.stringify(newHoliday),
      })
        .then((saved) => {
          if (saved && saved.id) {
            setHolidays((prev) => {
              const next = prev.map((h) => (h.id === newHoliday.id ? saved : h));
              storage.set(STORAGE_KEYS.HOLIDAYS, next);
              return next;
            });
          }
          if (data.deductEl) {
            void apiRequest<{ data: any }>("/leaves").then(() => refreshLeaves());
            void refreshAttendance();
          }
        })
        .catch(() => {});
      return newHoliday;
    },
    [holidays, canManageHolidays, user, toast]
  );

  const updateHoliday = useCallback(
    (id: string, updates: Partial<Holiday>): boolean => {
      if (!canManageHolidays) {
        toast.error("You do not have permission to update holidays.");
        return false;
      }
      const existing = holidays.find((h) => h.id === id);
      if (!existing) return false;

      const nextDate = updates.date ?? existing.date;
      const nextBranchIds = updates.applicableBranchIds ?? existing.applicableBranchIds;
      const nextName = (updates.name ?? existing.name).trim();

      if (!nextName || !nextDate || nextBranchIds.length === 0) {
        toast.error("Holiday name, date, and at least one applicable location are required.");
        return false;
      }

      const duplicate = holidays.find(
        (h) =>
          h.id !== id &&
          h.date === nextDate &&
          h.applicableBranchIds.some((bId) => nextBranchIds.includes(bId))
      );
      if (duplicate) {
        toast.error(
          `A holiday ("${duplicate.name}") already exists on ${nextDate} for one or more selected locations.`
        );
        return false;
      }

      const now = new Date().toISOString();
      const actor = user?.name || user?.email || "System";
      const updatedHoliday: Holiday = {
        ...existing,
        ...updates,
        name: nextName,
        date: nextDate,
        day: getDayOfWeek(nextDate),
        year: Number(nextDate.slice(0, 4)) || existing.year,
        updatedBy: actor,
        updatedAt: now,
      };
      const updated = holidays
        .map((h) => (h.id === id ? updatedHoliday : h))
        .sort((a, b) => a.date.localeCompare(b.date));
      storage.set(STORAGE_KEYS.HOLIDAYS, updated);
      setHolidays(updated);
      recordAuditLog(
        "Holiday Updated",
        "SETTINGS",
        `Holiday "${updatedHoliday.name}" (${updatedHoliday.date}, ${updatedHoliday.status ?? "PUBLISHED"}) updated.`,
        user || undefined
      );
      toast.success(`Holiday "${updatedHoliday.name}" updated.`);
      void apiRequest(`/leaves/holidays/${id}`, {
        method: "PUT",
        body: JSON.stringify(updatedHoliday),
      })
        .then(() => {
          if (existing.deductEl || updates.deductEl) {
            void refreshLeaves();
            void refreshAttendance();
          }
        })
        .catch(() => {});
      return true;
    },
    [holidays, canManageHolidays, user, toast]
  );

  const deleteHoliday = useCallback(
    (id: string): boolean => {
      if (!canManageHolidays) {
        toast.error("You do not have permission to delete holidays.");
        return false;
      }
      const existing = holidays.find((h) => h.id === id);
      if (!existing) return false;
      const updated = holidays.filter((h) => h.id !== id);
      storage.set(STORAGE_KEYS.HOLIDAYS, updated);
      setHolidays(updated);
      recordAuditLog(
        "Holiday Deleted",
        "SETTINGS",
        `Holiday "${existing.name}" (${existing.date}) deleted.`,
        user || undefined
      );
      toast.info(`Holiday "${existing.name}" deleted.`);
      void apiRequest(`/leaves/holidays/${id}`, {
        method: "DELETE",
      })
        .then(() => {
          if (existing.deductEl) {
            void refreshLeaves();
            void refreshAttendance();
          }
        })
        .catch(() => {});
      return true;
    },
    [holidays, canManageHolidays, user, toast]
  );

  // --- SHIFTS ---
  const addShift = useCallback((data: Omit<Shift, "id">): Shift => {
    const newId = `shift-${Date.now()}`;
    const newShift: Shift = { ...data, id: newId };
    const updated = [...shifts, newShift];
    storage.set(STORAGE_KEYS.SHIFTS, updated);
    setShifts(updated);
    toast.success(`Shift "${newShift.name}" created.`);
    void apiRequest<Shift>("/attendance/shifts", {
      method: "POST",
      body: JSON.stringify(data),
    })
      .then((created) => {
        setShifts((prev) => {
          const next = prev.map((s) => (s.id === newId ? created : s));
          storage.set(STORAGE_KEYS.SHIFTS, next);
          return next;
        });
      })
      .catch(() => {});
    return newShift;
  }, [shifts, toast]);

  const updateShift = useCallback((id: string, updates: Partial<Shift>) => {
    const updated = shifts.map((s) => (s.id === id ? { ...s, ...updates } : s));
    storage.set(STORAGE_KEYS.SHIFTS, updated);
    setShifts(updated);
    toast.success("Shift policy updated.");
    void apiRequest(`/attendance/shifts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    }).catch(() => {});
  }, [shifts, toast]);

  const deleteShift = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await apiRequest(`/attendance/shifts/${id}`, { method: "DELETE" });
        const updated = shifts.filter((s) => s.id !== id);
        storage.set(STORAGE_KEYS.SHIFTS, updated);
        setShifts(updated);
        toast.success("Shift policy deleted.");
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to delete shift policy.";
        toast.error(msg);
        return false;
      }
    },
    [shifts, toast]
  );

  // --- LEAVE WORKFLOW ---
  const applyLeave = useCallback(
    async (
      requestData: Omit<LeaveRequest, "id" | "appliedDate" | "status"> & { attachmentUrl?: string }
    ): Promise<void> => {
      let createdRecord: LeaveRequest;

      if (getAuthToken()) {
        createdRecord = await apiRequest<LeaveRequest>("/leaves/requests", {
          method: "POST",
          body: JSON.stringify(requestData),
        });
      } else {
        createdRecord = {
          ...requestData,
          id: `lr-${Date.now()}`,
          status: "PENDING",
          appliedDate: new Date().toISOString().split("T")[0],
        };
      }

      setLeaveRequests((prev) => {
        const next = [createdRecord, ...prev.filter((r) => r.id !== createdRecord.id)];
        storage.set(STORAGE_KEYS.LEAVE_REQUESTS, next);
        return next;
      });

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
      setNotifications((prev) => {
        const next = [newNotif, ...prev];
        storage.set(STORAGE_KEYS.NOTIFICATIONS, next);
        return next;
      });

      recordAuditLog(
        "Leave Application Submitted",
        "LEAVE",
        `Employee ${requestData.employeeId} applied for ${requestData.days} days (${requestData.fromDate} to ${requestData.toDate}).`,
        user || undefined
      );
      toast.success("Leave application submitted for approval!");

      if (getAuthToken()) {
        void syncLeavesData();
      }
    },
    [employees, leaveTypes, user, toast, syncLeavesData]
  );

  const approveLeave = useCallback((id: string) => {
    const req = leaveRequests.find((r) => r.id === id);
    if (!req) return;

    const updated = leaveRequests.map((r) =>
      r.id === id
        ? {
            ...r,
            status: "APPROVED" as const,
            reviewedBy: user?.name || "HR Admin",
            reviewedAt: new Date().toISOString().split("T")[0],
          }
        : r
    );
    storage.set(STORAGE_KEYS.LEAVE_REQUESTS, updated);
    setLeaveRequests(updated);

    // If leave covers today, update today's attendance to LEAVE
    const todayStr = new Date().toISOString().split("T")[0];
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
    void apiRequest(`/leaves/requests/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ decision: "APPROVED" }),
    })
      .then(() => syncLeavesData())
      .catch(() => {});
  }, [leaveRequests, attendance, user, toast, syncLeavesData]);

  const rejectLeave = useCallback((id: string, reason?: string) => {
    const updated = leaveRequests.map((r) =>
      r.id === id
        ? {
            ...r,
            status: "REJECTED" as const,
            reviewedBy: user?.name || "HR Admin",
            reviewedAt: new Date().toISOString().split("T")[0],
            rejectionReason: reason || "Operational requirement at current sprint.",
          }
        : r
    );
    storage.set(STORAGE_KEYS.LEAVE_REQUESTS, updated);
    setLeaveRequests(updated);

    recordAuditLog("Leave Request Rejected", "LEAVE", `Leave request ${id} rejected. Reason: ${reason || "N/A"}`, user || undefined, "WARNING");
    toast.info("Leave request marked as rejected.");
    void apiRequest(`/leaves/requests/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ decision: "REJECTED", rejectionReason: reason }),
    })
      .then(() => syncLeavesData())
      .catch(() => {});
  }, [leaveRequests, user, toast, syncLeavesData]);

  const loadAttendanceMonth = useCallback(async (monthStr: string) => {
    if (!monthStr || !getAuthToken()) return;
    try {
      const res = await apiRequest<{ attendanceRecords?: AttendanceRecord[]; records?: AttendanceRecord[] }>(
        `/attendance/bootstrap?month=${encodeURIComponent(monthStr)}`
      );
      const rows = res?.attendanceRecords ?? res?.records;
      if (!Array.isArray(rows) || rows.length === 0) return;
      setAttendance((prev) => {
        const byKey = new Map<string, AttendanceRecord>();
        const keyOf = (r: AttendanceRecord) =>
          r.employeeId && r.date ? `${r.employeeId}::${r.date}` : r.id;
        const hasPunches = (r: AttendanceRecord) => Boolean(r.firstIn && r.lastOut);
        for (const r of prev) byKey.set(keyOf(r), r);
        for (const r of rows) {
          const key = keyOf(r);
          const existing = byKey.get(key);
          // Avoid overwriting a record that has punches with an empty-punch duplicate
          if (existing && hasPunches(existing) && !hasPunches(r)) {
            continue;
          }
          byKey.set(key, r);
        }
        return Array.from(byKey.values());
      });
    } catch {
      // Ignore if offline
    }
  }, []);

  // --- ATTENDANCE REGULARIZATION ---
  const applyRegularization = useCallback(
    async (data: Omit<AttendanceRegularization, "id" | "appliedDate" | "status">): Promise<void> => {
      const existingAtt = attendance.find(
        (a) => a.employeeId === data.employeeId && a.date === data.date
      );
      const snapshot: RegularizationSnapshot = {
        originalFirstIn:
          data.originalFirstIn !== undefined
            ? data.originalFirstIn
            : (existingAtt?.firstIn ?? null),
        originalLastOut:
          data.originalLastOut !== undefined
            ? data.originalLastOut
            : (existingAtt?.lastOut ?? null),
        originalStatus: data.originalStatus ?? existingAtt?.status ?? "ABSENT",
      };

      let createdWithSnapshot: AttendanceRegularization;

      if (getAuthToken()) {
        const created = await apiRequest<AttendanceRegularization>("/attendance/regularizations", {
          method: "POST",
          body: JSON.stringify({
            employeeId: data.employeeId,
            date: data.date,
            missingPunchType: data.missingPunchType,
            requestedTime: data.requestedTime,
            reason: data.reason,
          }),
        });
        saveRegSnapshot(created.id, created.employeeId, created.date, snapshot);
        createdWithSnapshot = { ...created, ...snapshot };
      } else {
        const newId = `reg-${Date.now()}`;
        saveRegSnapshot(newId, data.employeeId, data.date, snapshot);
        createdWithSnapshot = {
          ...data,
          ...snapshot,
          id: newId,
          status: "PENDING",
          appliedDate: new Date().toISOString().split("T")[0],
        };
      }

      setRegularizations((prev) => {
        const next = [
          createdWithSnapshot,
          ...prev.filter((r) => r.id !== createdWithSnapshot.id),
        ];
        storage.set(STORAGE_KEYS.REGULARIZATIONS, next);
        return next;
      });

      toast.success("Attendance regularization request submitted!");
    },
    [attendance, toast]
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

      const existingAtt = attendance.find(
        (a) => a.employeeId === reg.employeeId && a.date === reg.date
      );
      const snapshot: RegularizationSnapshot =
        reg.originalStatus !== undefined
          ? {
              originalFirstIn: reg.originalFirstIn ?? null,
              originalLastOut: reg.originalLastOut ?? null,
              originalStatus: reg.originalStatus,
            }
          : {
              originalFirstIn: existingAtt?.firstIn ?? null,
              originalLastOut: existingAtt?.lastOut ?? null,
              originalStatus: existingAtt?.status ?? "ABSENT",
            };
      saveRegSnapshot(reg.id, reg.employeeId, reg.date, snapshot);

      const updatedRegs = regularizations.map((r) =>
        r.id === id
          ? {
              ...r,
              ...snapshot,
              status: "APPROVED" as const,
              approvedBy: user?.name || "Manager",
            }
          : r
      );
      storage.set(STORAGE_KEYS.REGULARIZATIONS, updatedRegs);
      setRegularizations(updatedRegs);

      // Parse requested time (supports single "HH:mm" or range "HH:mm - HH:mm" for BOTH)
      const timeParts = reg.requestedTime.includes("-")
        ? reg.requestedTime.split("-").map((s) => s.trim())
        : [reg.requestedTime.trim()];
      const reqIn = timeParts[0] || reg.requestedTime;
      const reqOut = timeParts[1] || timeParts[0] || reg.requestedTime;

      const computeUpdatedTimes = (a?: AttendanceRecord) => {
        const nextFirstIn =
          reg.missingPunchType === "IN" || reg.missingPunchType === "BOTH"
            ? reqIn
            : (a?.firstIn ?? null);
        const nextLastOut =
          reg.missingPunchType === "OUT" || reg.missingPunchType === "BOTH"
            ? reqOut
            : (a?.lastOut ?? null);
        const nextWorkingHours =
          nextFirstIn && nextLastOut
            ? calculateHours(nextFirstIn, nextLastOut)
            : (a?.workingHours ?? 0);
        return { nextFirstIn, nextLastOut, nextWorkingHours };
      };

      // Update existing attendance record or create one if the day was missing
      const updatedAtt = existingAtt
        ? attendance.map((a) => {
            if (a.employeeId === reg.employeeId && a.date === reg.date) {
              const { nextFirstIn, nextLastOut, nextWorkingHours } = computeUpdatedTimes(a);
              return {
                ...a,
                status: "PRESENT" as const,
                lateMinutes: 0,
                firstIn: nextFirstIn,
                lastOut: nextLastOut,
                workingHours: nextWorkingHours,
                regularizationId: reg.id,
              };
            }
            return a;
          })
        : [
            (() => {
              const { nextFirstIn, nextLastOut, nextWorkingHours } = computeUpdatedTimes();
              return {
                id: `att-${reg.date}-${reg.employeeId}`,
                employeeId: reg.employeeId,
                date: reg.date,
                shiftId: shifts[0]?.id || "shift-gen",
                firstIn: nextFirstIn,
                lastOut: nextLastOut,
                workingHours: nextWorkingHours,
                lateMinutes: 0,
                status: "PRESENT" as const,
                punches: [],
                regularizationId: reg.id,
              };
            })(),
            ...attendance,
          ];
      storage.set(STORAGE_KEYS.ATTENDANCE, updatedAtt);
      setAttendance(updatedAtt);

      toast.success("Attendance regularization approved.");
      void apiRequest(`/attendance/regularizations/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ decision: "APPROVED" }),
      }).catch(() => {});
    },
    [regularizations, attendance, shifts, user, toast]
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
      void apiRequest(`/attendance/regularizations/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ decision: "REJECTED", comments: comment }),
      }).catch(() => {});
    },
    [regularizations, user, toast]
  );

  // --- WEB PUNCH IN / OUT ---
  const punchAttendance = useCallback(
    (employeeId: string, type: "IN" | "OUT") => {
      const todayStr = new Date().toISOString().split("T")[0];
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
      void apiRequest<AttendanceRecord>("/attendance/punch", {
        method: "POST",
        body: JSON.stringify({ employeeId, type, source: "WEB", date: todayStr, time: timeStr }),
      }).catch(() => {});
    },
    [attendance, user, toast]
  );

  // --- UI-ONLY GEO LOCATION + SELFIE PUNCH ---
  const punchGeoSelfieAttendance = useCallback(
    (input: GeoSelfiePunchInput): PunchLog => {
      const capturedAt = input.capturedAtIso ? new Date(input.capturedAtIso) : new Date();
      const dateStr = getLocalDateStr(capturedAt);
      const timeStr = getLocalTimeStr(capturedAt);
      const emp = employees.find(
        (e) => e.id === input.employeeId || e.employeeCode === input.employeeId
      );
      const resolvedEmpId = emp?.id || input.employeeId;
      const shiftId = emp?.shiftId || shifts[0]?.id || "shift-gen";
      const coordLabel = `${input.latitude.toFixed(5)}, ${input.longitude.toFixed(5)}`;
      const locationLabel = input.address?.trim() || `GPS (${coordLabel})`;

      const punch: PunchLog = {
        id: `geo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        time: timeStr,
        date: dateStr,
        timestampIso: capturedAt.toISOString(),
        type: input.type,
        source: "MOBILE_GPS",
        location: locationLabel,
        photoDataUrl: input.photoDataUrl,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracyMeters: input.accuracyMeters,
        address: input.address,
        deviceInfo: input.deviceInfo,
        workMode: input.workMode || "OFFICE",
        remarks: input.remarks?.trim() || undefined,
      };

      const entry: StoredGeoSelfiePunch = {
        employeeId: resolvedEmpId,
        date: dateStr,
        shiftId,
        punch,
      };

      const existingGeoEntries = storage.get<StoredGeoSelfiePunch[]>(STORAGE_KEYS.GEO_SELFIE_PUNCHES, []);
      const updatedGeoEntries = [entry, ...existingGeoEntries];
      storage.set(STORAGE_KEYS.GEO_SELFIE_PUNCHES, updatedGeoEntries);

      const updatedAttendance = applyGeoSelfieEntry(attendance, employees, shifts, entry);
      storage.set(STORAGE_KEYS.ATTENDANCE, updatedAttendance);
      setAttendance(updatedAttendance);

      if (input.photoDataUrl && getAuthToken()) {
        void apiRequest<{ id: string; url: string }>("/attendance/selfie-upload", {
          method: "POST",
          body: JSON.stringify({
            employeeId: resolvedEmpId,
            fileName: `selfie-${dateStr}-${punch.id}.jpg`,
            mimeType: "image/jpeg",
            dataUrl: input.photoDataUrl,
          }),
        }).catch(() => {
          // Non-blocking: local preview remains intact if upload fails
        });
      }

      recordAuditLog(
        `Geo-Selfie Punch ${input.type}`,
        "ATTENDANCE",
        `Selfie & GPS punch-${input.type} on ${dateStr} at ${timeStr} (${locationLabel}) for ${resolvedEmpId}.`,
        user || undefined
      );
      toast.success(`Punch-${input.type} recorded with live location & photo at ${timeStr}!`);

      return punch;
    },
    [attendance, employees, shifts, user, toast]
  );

  // --- PAYROLL RUN WORKFLOW ---
  const processPayrollRun = useCallback(
    (
      month: string,
      employeeIds: string[],
      overrides?: Record<string, { incentive?: number; tds?: number }>
    ) => {
      const monthName = month === "2026-11" ? "November 2026" : month === "2026-10" ? "October 2026" : "September 2026";
      const newPayrollRecords: PayrollRecord[] = employeeIds.map((empId) => {
        const emp = employees.find((e) => e.id === empId);
        const comp = calculateSalaryComponents(emp?.monthlyCtc || 100000);
        const [yNum, mNum] = month.split("-").map(Number);
        const workingDaysInMonth = new Date(yNum, mNum, 0).getDate() || 30;

        // Late Arrival Policy (leave_policy_2027.pdf):
        // 1st & 2nd late = 0 deduction; 3rd late = 1 day; 4th+ = 0.5 day each
        const lateCount = attendance.filter(
          (a) => a.employeeId === empId && a.date.startsWith(month) && a.status === "LATE"
        ).length;
        const lopDays =
          lateCount <= 2 ? 0 : lateCount === 3 ? 1 : 1 + (lateCount - 3) * 0.5;
        const lopDeduction = Math.round((comp.grossEarnings / workingDaysInMonth) * lopDays);
        const totalDeductions = comp.totalDeductions + lopDeduction;
        const netSalary = Math.max(0, comp.netSalary - lopDeduction);

        return {
          id: `pay-${month}-${empId}`,
          month,
          monthName,
          employeeId: empId,
          workingDaysInMonth,
          presentDays: Math.max(0, workingDaysInMonth - lopDays),
          paidLeaveDays: 0,
          lopDays,
          grossSalary: comp.grossEarnings,
          totalDeductions,
          netSalary,
          pfDeduction: comp.pfEmployee,
          esicDeduction: comp.esicEmployee,
          ptDeduction: comp.professionalTax,
          tdsDeduction: comp.tdsMonthly,
          lopDeduction,
          status: "PROCESSED",
          processedDate: "2026-11-20",
          paymentMode: "BANK_TRANSFER",
          transactionRef: `CMS-HDFC-NOV-${empId.replace("EMP-", "")}`,
        };
      });

      // Keep existing records for other employees in this month and merge new ones
      const newEmpIdSet = new Set(employeeIds);
      const existingFiltered = payroll.filter(
        (p) => !(p.month === month && newEmpIdSet.has(p.employeeId))
      );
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
      const monthShortName = monthName.split(" ")[0];
      const existingPayslipsFiltered = payslips.filter(
        (ps) => !(ps.month === monthShortName && newEmpIdSet.has(ps.employeeId))
      );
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
      void apiRequest<{ payrollRecords: PayrollRecord[]; payslips: Payslip[] }>("/payroll/run", {
        method: "POST",
        body: JSON.stringify({ month, employeeIds, overrides }),
      })
        .then((res) => {
          if (res?.payrollRecords?.length) {
            setPayroll((prev) => {
              const newEmpIds = new Set(res.payrollRecords.map((r: any) => r.employeeId));
              const next = [
                ...res.payrollRecords,
                ...prev.filter((p) => !(p.month === month && newEmpIds.has(p.employeeId))),
              ];
              storage.set(STORAGE_KEYS.PAYROLL, next);
              return next;
            });
          }
          if (res?.payslips?.length) {
            setPayslips((prev) => {
              const newPsEmpIds = new Set(res.payslips.map((ps: any) => ps.employeeId));
              const mShort = monthName.split(" ")[0];
              const next = [
                ...res.payslips,
                ...prev.filter((ps) => !((ps.month === month || ps.month === mShort) && newPsEmpIds.has(ps.employeeId))),
              ];
              storage.set(STORAGE_KEYS.PAYSLIPS, next);
              return next;
            });
          }
        })
        .catch(() => {});
    },
    [employees, payroll, payslips, user, toast]
  );

  // --- LEAVE POLICIES ---
  const updateLeavePolicy = useCallback((id: string, updates: Partial<LeaveType>) => {
    void (async () => {
      try {
        await apiRequest(`/leaves/types/${id}`, {
          method: "PATCH",
          body: JSON.stringify(updates),
        });
        setLeaveTypes((prev) => {
          const updated = prev.map((lt) => (lt.id === id ? { ...lt, ...updates } : lt));
          storage.set(STORAGE_KEYS.LEAVE_TYPES, updated);
          return updated;
        });
        toast.success("Leave policy configuration saved.");
      } catch (err: any) {
        toast.error(err?.message || "Failed to save leave policy configuration.");
      }
    })();
  }, [toast]);

  // --- SETTINGS ---
  const updateSettings = useCallback((updates: Partial<CompanySettings>) => {
    void (async () => {
      try {
        await apiRequest("/organization/settings", {
          method: "PATCH",
          body: JSON.stringify(updates),
        });
        setSettings((prev) => {
          const mergedPolicy = updates.attendancePolicy
            ? { ...(prev.attendancePolicy ?? {}), ...updates.attendancePolicy }
            : prev.attendancePolicy;
          const updated = {
            ...prev,
            ...updates,
            ...(mergedPolicy ? { attendancePolicy: mergedPolicy } : {}),
          };
          storage.set(STORAGE_KEYS.SETTINGS, updated);
          return updated;
        });
        recordAuditLog("Company Settings Modified", "SETTINGS", "Updated organizational parameters.", user || undefined);
        toast.success("Company settings updated successfully.");
      } catch (err: any) {
        toast.error(err?.message || "Failed to update company settings.");
      }
    })();
  }, [user, toast]);

  // --- NOTIFICATIONS ---
  const markNotificationRead = useCallback((id: string) => {
    const updated = notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n));
    storage.set(STORAGE_KEYS.NOTIFICATIONS, updated);
    setNotifications(updated);
    apiRequest(`/system/notifications/${id}/read`, { method: "PATCH" }).catch(() => {});
  }, [notifications]);

  const markAllNotificationsRead = useCallback(() => {
    const updated = notifications.map((n) => ({ ...n, isRead: true }));
    storage.set(STORAGE_KEYS.NOTIFICATIONS, updated);
    setNotifications(updated);
    apiRequest("/system/notifications/read-all", { method: "POST" }).catch(() => {});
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
    if (!doc.r2Key) return;
    void apiRequest(`/employees/${doc.employeeId}/documents`, {
      method: "POST",
      body: JSON.stringify({
        title: doc.title,
        category: doc.category,
        fileSize: doc.fileSize,
        fileType: doc.fileType,
        r2Key: doc.r2Key,
      }),
    }).catch(() => {});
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
    docs.forEach((doc) => {
      void apiRequest(`/employees/${doc.employeeId}/documents`, {
        method: "POST",
        body: JSON.stringify({
          title: doc.title,
          category: doc.category,
          fileSize: doc.fileSize,
          fileType: doc.fileType,
        }),
      }).catch(() => {});
    });
  }, []);

  // --- RECRUITMENT & ATS ACTIONS ---
  const addJob = useCallback(async (jobData: Omit<JobPosting, "id" | "postedDate" | "applicantsCount">): Promise<JobPosting | null> => {
    try {
      const created = await apiRequest<JobPosting>("/recruitment/jobs", {
        method: "POST",
        body: JSON.stringify(jobData),
      });
      const deptName =
        jobData.departmentName ||
        departments.find((d) => d.id === created.departmentId)?.name ||
        "";
      const enriched: JobPosting = {
        ...created,
        departmentName: deptName,
        applicantsCount: created.applicantsCount ?? 0,
      };
      setJobs((prev) => {
        const next = [enriched, ...prev];
        storage.set(STORAGE_KEYS.JOBS, next);
        return next;
      });
      toast.success(`Job requisition "${enriched.title}" created.`);
      recordAuditLog(`Job Requisition Created: ${enriched.title}`, "SYSTEM", `Openings: ${enriched.openingsCount}`, user || undefined);
      return enriched;
    } catch (err: any) {
      toast.error(err?.message || "Failed to create job requisition.");
      return null;
    }
  }, [departments, user, toast]);

  const updateJobStatus = useCallback(async (id: string, status: JobPosting["status"]): Promise<boolean> => {
    try {
      await apiRequest(`/recruitment/jobs/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setJobs((prev) => {
        const next = prev.map((j) => (j.id === id ? { ...j, status } : j));
        storage.set(STORAGE_KEYS.JOBS, next);
        return next;
      });
      toast.info(`Job status updated to ${status}.`);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Failed to update job status.");
      return false;
    }
  }, [toast]);

  const addCandidate = useCallback(async (candidateData: Omit<Candidate, "id" | "appliedDate">): Promise<Candidate | null> => {
    try {
      const created = await apiRequest<Candidate>("/recruitment/candidates", {
        method: "POST",
        body: JSON.stringify(candidateData),
      });
      const jobTitle =
        candidateData.jobTitle ||
        jobs.find((j) => j.id === created.jobId)?.title ||
        "";
      const enriched: Candidate = { ...created, jobTitle };
      setCandidates((prev) => {
        const next = [enriched, ...prev];
        storage.set(STORAGE_KEYS.CANDIDATES, next);
        return next;
      });
      setJobs((prev) => {
        const next = prev.map((j) =>
          j.id === enriched.jobId ? { ...j, applicantsCount: (j.applicantsCount || 0) + 1 } : j
        );
        storage.set(STORAGE_KEYS.JOBS, next);
        return next;
      });
      toast.success(`Candidate "${enriched.fullName}" added to pipeline.`);
      return enriched;
    } catch (err: any) {
      toast.error(err?.message || "Failed to add candidate.");
      return null;
    }
  }, [jobs, toast]);

  const updateCandidateStage = useCallback(async (id: string, stage: Candidate["stage"]): Promise<boolean> => {
    const cand = candidates.find((c) => c.id === id);
    try {
      await apiRequest(`/recruitment/candidates/${id}/stage`, {
        method: "PATCH",
        body: JSON.stringify({ stage }),
      });
      setCandidates((prev) => {
        const next = prev.map((c) => (c.id === id ? { ...c, stage } : c));
        storage.set(STORAGE_KEYS.CANDIDATES, next);
        return next;
      });
      toast.success(`Candidate ${cand?.fullName || ""} moved to stage: ${stage}.`);
      recordAuditLog(`Candidate Stage Updated`, "EMPLOYEE", `${cand?.fullName || id} -> ${stage}`, user || undefined);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Failed to update candidate stage.");
      return false;
    }
  }, [candidates, user, toast]);

  // --- ASSET MANAGEMENT ACTIONS ---
  const addAsset = useCallback(async (assetData: Omit<CompanyAsset, "id">): Promise<CompanyAsset | null> => {
    try {
      const created = await apiRequest<CompanyAsset>("/assets", {
        method: "POST",
        body: JSON.stringify(assetData),
      });
      setAssets((prev) => {
        const next = [created, ...prev];
        storage.set(STORAGE_KEYS.ASSETS, next);
        return next;
      });
      toast.success(`Asset "${created.name}" [${created.assetTag}] registered.`);
      recordAuditLog(`Asset Registered: ${created.assetTag}`, "SETTINGS", created.name, user || undefined);
      return created;
    } catch (err: any) {
      toast.error(err?.message || "Failed to register asset.");
      return null;
    }
  }, [user, toast]);

  const allocateAsset = useCallback(async (assetId: string, employeeId: string, employeeName: string): Promise<boolean> => {
    const emp = employees.find((e) => e.id === employeeId);
    try {
      const updatedAsset = await apiRequest<CompanyAsset>(`/assets/${assetId}/allocate`, {
        method: "POST",
        body: JSON.stringify({ employeeId }),
      });
      setAssets((prev) => {
        const next = prev.map((a) => {
          if (a.id === assetId) {
            return {
              ...a,
              ...updatedAsset,
              status: "ALLOCATED" as const,
              assignedToEmployeeId: employeeId,
              assignedToEmployeeName: employeeName,
              assignedDate: updatedAsset.assignedDate || new Date().toISOString().split("T")[0],
              department: emp ? departments.find((d) => d.id === emp.departmentId)?.name : a.department,
            };
          }
          return a;
        });
        storage.set(STORAGE_KEYS.ASSETS, next);
        return next;
      });
      toast.success(`Asset allocated to ${employeeName}.`);
      recordAuditLog(`Asset Allocated`, "EMPLOYEE", `Asset ID ${assetId} assigned to ${employeeName}`, user || undefined);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Failed to allocate asset.");
      return false;
    }
  }, [employees, departments, user, toast]);

  const returnAsset = useCallback(async (assetId: string): Promise<boolean> => {
    const targetAsset = assets.find((a) => a.id === assetId);
    try {
      await apiRequest(`/assets/${assetId}/return`, { method: "POST" });
      setAssets((prev) => {
        const next = prev.map((a) => {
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
        storage.set(STORAGE_KEYS.ASSETS, next);
        return next;
      });
      toast.info(`Asset ${targetAsset?.assetTag || ""} checked back into available stock.`);
      recordAuditLog(`Asset Returned`, "SYSTEM", `Asset ${targetAsset?.assetTag || assetId} returned to IT Stock`, user || undefined);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Failed to return asset.");
      return false;
    }
  }, [assets, user, toast]);

  // --- DYNAMIC ONBOARDING ENGINE METHODS ---
  const getCandidateDossier = useCallback(
    (employeeId: string) => {
      return onboardingDossiers.find((d) => d.employeeId === employeeId);
    },
    [onboardingDossiers]
  );

  const saveOnboardingDraft = useCallback(
    async (employeeId: string, formData: Record<string, any>, currentSectionId?: string): Promise<boolean> => {
      const now = new Date().toISOString();
      try {
        const serverDossier = await apiRequest<CandidateDossier>(`/onboarding/dossiers/${employeeId}/draft`, {
          method: "PATCH",
          body: JSON.stringify({ formData, currentSectionId }),
        });

        setOnboardingDossiers((prev) => {
          const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
          const mergedDossier: CandidateDossier =
            existingIdx >= 0
              ? {
                  ...prev[existingIdx],
                  ...serverDossier,
                  formData: { ...prev[existingIdx].formData, ...formData, ...(serverDossier?.formData || {}) },
                  lastSavedAt: now,
                }
              : serverDossier || {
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
          const nextDossiers =
            existingIdx >= 0
              ? prev.map((d, idx) => (idx === existingIdx ? mergedDossier : d))
              : [...prev, mergedDossier];
          storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
          return nextDossiers;
        });

        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to save onboarding draft.";
        toast.error(msg);
        return false;
      }
    },
    [onboardingConfig, toast]
  );

  const uploadCandidateDocument = useCallback(
    async (
      employeeId: string,
      requirementId: string,
      fileData: { name: string; size: string; type: string; url?: string; dataUrl?: string }
    ): Promise<boolean> => {
      try {
        let resolvedUrl = fileData.url;
        let resolvedId = `up-${Date.now()}`;
        let resolvedType = fileData.type;
        let resolvedR2Key: string | undefined;

        if (fileData.dataUrl) {
          const uploaded = await apiRequest<{
            id: string;
            url: string;
            r2Key: string | null;
            fileName: string;
            mimeType: string;
          }>(`/onboarding/dossiers/${employeeId}/upload`, {
            method: "POST",
            body: JSON.stringify({
              fileName: fileData.name,
              mimeType: fileData.type || "application/octet-stream",
              dataUrl: fileData.dataUrl,
            }),
          });
          resolvedId = uploaded.id || resolvedId;
          resolvedUrl = uploaded.url;
          resolvedType = uploaded.mimeType || resolvedType;
          resolvedR2Key = uploaded.r2Key ?? uploaded.id;
        }

        const now = new Date().toISOString();
        const existingDossier = onboardingDossiers.find((d) => d.employeeId === employeeId);
        const newDoc: CandidateUploadedDoc = {
          id: resolvedId,
          requirementId,
          name: fileData.name,
          size: fileData.size,
          type: resolvedType,
          url: resolvedUrl,
          r2Key: resolvedR2Key,
          uploadedAt: now,
          status: "UPLOADED",
        };

        const filteredDocs = (existingDossier?.uploadedDocuments || []).filter(
          (d) => d.requirementId !== requirementId
        );
        const nextUploadedDocs = [...filteredDocs, newDoc];

        const serverDossier = await apiRequest<CandidateDossier>(`/onboarding/dossiers/${employeeId}/draft`, {
          method: "PATCH",
          body: JSON.stringify({ uploadedDocuments: nextUploadedDocs }),
        });

        setOnboardingDossiers((prev) => {
          const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
          const updatedDossier: CandidateDossier =
            existingIdx >= 0
              ? {
                  ...prev[existingIdx],
                  ...serverDossier,
                  uploadedDocuments: nextUploadedDocs,
                  lastSavedAt: now,
                }
              : serverDossier || {
                  id: `dos-${Date.now()}`,
                  employeeId,
                  configId: onboardingConfig.id,
                  configVersion: onboardingConfig.version,
                  status: "IN_PROGRESS",
                  formData: {},
                  uploadedDocuments: nextUploadedDocs,
                  lastSavedAt: now,
                };
          const nextDossiers =
            existingIdx >= 0
              ? prev.map((d, idx) => (idx === existingIdx ? updatedDossier : d))
              : [...prev, updatedDossier];
          storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
          return nextDossiers;
        });

        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : `Failed to upload "${fileData.name}".`;
        toast.error(msg);
        return false;
      }
    },
    [onboardingConfig, onboardingDossiers, toast]
  );

  const removeCandidateDocument = useCallback(
    async (employeeId: string, requirementId: string): Promise<boolean> => {
      const existingDossier = onboardingDossiers.find((d) => d.employeeId === employeeId);
      if (!existingDossier) return true;

      const nextDocs = existingDossier.uploadedDocuments.filter((d) => d.requirementId !== requirementId);
      const now = new Date().toISOString();

      try {
        await apiRequest(`/onboarding/dossiers/${employeeId}/draft`, {
          method: "PATCH",
          body: JSON.stringify({ uploadedDocuments: nextDocs }),
        });

        setOnboardingDossiers((prev) => {
          const nextDossiers = prev.map((d) =>
            d.employeeId === employeeId
              ? { ...d, uploadedDocuments: nextDocs, lastSavedAt: now }
              : d
          );
          storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
          return nextDossiers;
        });

        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to remove document.";
        toast.error(msg);
        return false;
      }
    },
    [onboardingDossiers, toast]
  );

  const submitOnboarding = useCallback(
    async (
      employeeId: string,
      formData: Record<string, any>,
      uploadedDocs: CandidateUploadedDoc[]
    ): Promise<boolean> => {
      const now = new Date().toISOString();
      try {
        const res = await apiRequest<
          CandidateDossier & {
            emailDelivery?: {
              candidateResult?: EmailDeliveryStatus;
              hrResult?: EmailDeliveryStatus;
            };
          }
        >(`/onboarding/dossiers/${employeeId}/submit`, {
          method: "POST",
          body: JSON.stringify({ formData, uploadedDocuments: uploadedDocs }),
        });

        setOnboardingDossiers((prev) => {
          const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
          const mergedDossier: CandidateDossier =
            existingIdx >= 0
              ? {
                  ...prev[existingIdx],
                  ...res,
                  formData: { ...prev[existingIdx].formData, ...formData },
                  uploadedDocuments: uploadedDocs.length > 0 ? uploadedDocs : prev[existingIdx].uploadedDocuments,
                  status: res?.status || "SUBMITTED",
                  submittedAt: res?.submittedAt || now,
                  lastSavedAt: now,
                }
              : res || {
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

          const nextDossiers =
            existingIdx >= 0
              ? prev.map((d, idx) => (idx === existingIdx ? mergedDossier : d))
              : [...prev, mergedDossier];
          storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
          return nextDossiers;
        });

        const edu = formData.education ?? formData["sec-education"] ?? formData["sec_education"];
        const exp = formData.experience ?? formData["sec-experience"] ?? formData["sec_experience"];
        const empPatch: Partial<Employee> = {
          firstName: formData.firstName || undefined,
          middleName: formData.middleName || undefined,
          lastName: formData.lastName || undefined,
          dob: formData.dob || undefined,
          gender: formData.gender || undefined,
          bloodGroup: formData.bloodGroup || undefined,
          maritalStatus: formData.maritalStatus || undefined,
          personalEmail: formData.personalEmail || undefined,
          phone: formData.phone || formData.personalMobile || undefined,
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
          educationDetails: Array.isArray(edu) ? edu : undefined,
          workExperienceDetails: Array.isArray(exp) ? exp : undefined,
          bankName: formData.bankName,
          accountHolderName: formData.accountHolderName,
          accountNumber: formData.accountNumber,
          ifscCode: formData.ifscCode,
          pan: formData.pan,
          aadhaar: formData.aadhaar,
          uan: formData.uan,
          onboardingStatus: "SUBMITTED",
        };

        setEmployees((prev) => {
          const next = prev.map((e) => (e.id === employeeId ? { ...e, ...empPatch } : e));
          storage.set(STORAGE_KEYS.EMPLOYEES, next);
          return next;
        });

        // Refresh documents vault from backend so Document Vault stays synced without duplicating records
        void apiRequest<EmployeeDocument[]>("/employees/documents")
          .then((docs) => {
            if (Array.isArray(docs)) {
              setDocuments(docs);
              storage.set(STORAGE_KEYS.DOCUMENTS, docs);
            }
          })
          .catch(() => {});

        recordAuditLog("Onboarding Dossier Submitted", "EMPLOYEE", `Employee ID: ${employeeId}`, user || undefined);
        const emailNote = res?.emailDelivery?.candidateResult?.sent
          ? " Confirmation email sent."
          : "";
        toast.success(`Onboarding submitted successfully for HR verification.${emailNote}`);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to submit onboarding dossier.";
        toast.error(msg);
        return false;
      }
    },
    [onboardingConfig, user, toast]
  );

  const reviewOnboardingDossier = useCallback(
    async (
      employeeId: string,
      action: "APPROVE" | "REQUEST_CHANGES" | "REJECT",
      notes?: string
    ): Promise<boolean> => {
      const now = new Date().toISOString();
      const decision =
        action === "APPROVE" ? "APPROVED" : action === "REQUEST_CHANGES" ? "CHANGES_REQUESTED" : "REJECTED";

      try {
        const res = await apiRequest<
          CandidateDossier & { employeeCode?: string; emailDelivery?: EmailDeliveryStatus }
        >(`/onboarding/dossiers/${employeeId}/review`, {
          method: "POST",
          body: JSON.stringify({ decision, reviewNotes: notes }),
        });

        setOnboardingDossiers((prev) => {
          const existingIdx = prev.findIndex((d) => d.employeeId === employeeId);
          const updatedDossier: CandidateDossier =
            existingIdx >= 0
              ? {
                  ...prev[existingIdx],
                  ...res,
                  status: decision,
                  reviewNotes: notes ?? prev[existingIdx].reviewNotes,
                  reviewedAt: res?.reviewedAt || now,
                  reviewedBy: res?.reviewedBy || user?.name || "HR Admin",
                  approvedAt: action === "APPROVE" ? res?.approvedAt || now : prev[existingIdx].approvedAt,
                }
              : {
                  ...res,
                  id: res?.id || `dos-${Date.now()}`,
                  employeeId,
                  configId: res?.configId || onboardingConfig.id,
                  configVersion: res?.configVersion || onboardingConfig.version,
                  status: decision,
                  formData: res?.formData || {},
                  uploadedDocuments: res?.uploadedDocuments || [],
                  reviewNotes: notes,
                  reviewedAt: now,
                  reviewedBy: user?.name || "HR Admin",
                  approvedAt: action === "APPROVE" ? now : undefined,
                  lastSavedAt: now,
                };

          const nextDossiers =
            existingIdx >= 0
              ? prev.map((d, idx) => (idx === existingIdx ? updatedDossier : d))
              : [...prev, updatedDossier];
          storage.set(STORAGE_KEYS.ONBOARDING_DOSSIERS, nextDossiers);
          return nextDossiers;
        });

        setEmployees((prev) => {
          const next = prev.map((emp) => {
            if (emp.id !== employeeId) return emp;
            if (action === "APPROVE") {
              return {
                ...emp,
                onboardingCompleted: true,
                onboardingStatus: "VERIFIED" as const,
                status: "ACTIVE" as const,
                employeeCode: res?.employeeCode || emp.employeeCode,
              };
            }
            if (action === "REQUEST_CHANGES") {
              return {
                ...emp,
                onboardingStatus: "IN_PROGRESS" as const,
              };
            }
            return {
              ...emp,
              status: "TERMINATED" as const,
            };
          });
          storage.set(STORAGE_KEYS.EMPLOYEES, next);
          return next;
        });

        const emailSuffix = res?.emailDelivery?.sent ? ` Email sent to ${res.emailDelivery.recipient}.` : "";
        if (action === "APPROVE") {
          recordAuditLog("Onboarding Approved", "EMPLOYEE", `Employee ID: ${employeeId}`, user || undefined);
          toast.success(
            `Candidate onboarding approved${res?.employeeCode ? ` (${res.employeeCode})` : ""}.${emailSuffix}`
          );
        } else if (action === "REQUEST_CHANGES") {
          recordAuditLog(
            "Onboarding Changes Requested",
            "EMPLOYEE",
            `Employee ID: ${employeeId}. Notes: ${notes || ""}`,
            user || undefined
          );
          toast.info(`Changes requested & dossier returned.${emailSuffix}`);
        } else {
          recordAuditLog(
            "Onboarding Rejected",
            "EMPLOYEE",
            `Employee ID: ${employeeId}. Reason: ${notes || ""}`,
            user || undefined
          );
          toast.error(`Candidate onboarding rejected.${emailSuffix}`);
        }

        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to submit onboarding review.";
        toast.error(msg);
        return false;
      }
    },
    [onboardingConfig, user, toast]
  );

  const updateOnboardingConfig = useCallback(
    async (updates: Partial<OnboardingConfig>): Promise<boolean> => {
      const updatedPayload = { ...onboardingConfig, ...updates };
      try {
        const saved = await apiRequest<OnboardingConfig>("/onboarding/config", {
          method: "PUT",
          body: JSON.stringify(updatedPayload),
        });
        const merged = saved || updatedPayload;
        setOnboardingConfig(merged);
        storage.set(STORAGE_KEYS.ONBOARDING_CONFIG, merged);
        toast.info("Onboarding configuration saved.");
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to update onboarding configuration.";
        toast.error(msg);
        return false;
      }
    },
    [onboardingConfig, toast]
  );

  const publishOnboardingConfig = useCallback(async (): Promise<boolean> => {
    try {
      const published = await apiRequest<OnboardingConfig>("/onboarding/config/publish", {
        method: "POST",
      });
      setOnboardingConfig(published);
      storage.set(STORAGE_KEYS.ONBOARDING_CONFIG, published);
      recordAuditLog("Onboarding Config Published", "SETTINGS", `Version ${published.version}`, user || undefined);
      toast.success(`Onboarding Configuration v${published.version} published successfully!`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to publish onboarding configuration.";
      toast.error(msg);
      return false;
    }
  }, [user, toast]);

  const uploadEmployeeDocumentFile = useCallback(
    async (
      employeeId: string,
      payload: {
        title: string;
        category: EmployeeDocument["category"];
        fileName: string;
        mimeType: string;
        dataUrl: string;
      }
    ): Promise<EmployeeDocument | null> => {
      try {
        const created = await apiRequest<EmployeeDocument>(`/employees/${employeeId}/documents/upload`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        if (!created) return null;
        setDocuments((prev) => {
          const next = [created, ...prev.filter((d) => d.id !== created.id)];
          storage.set(STORAGE_KEYS.DOCUMENTS, next);
          return next;
        });
        toast.success(`Uploaded "${created.title}" to document vault.`);
        return created;
      } catch (err: any) {
        toast.error(err?.message || "Failed to upload document.");
        return null;
      }
    },
    [toast]
  );

  const sendEmployeeCredentials = useCallback(
    async (
      employeeId: string,
      emailType?: "work" | "personal" | "both",
      officialEmail?: string
    ): Promise<boolean> => {
      try {
        const res = await apiRequest<{
          employeeId: string;
          employeeCode: string;
          officialEmail?: string;
          recipient: string;
          sent: boolean;
          mode: string;
          reason?: string;
        }>(`/employees/${employeeId}/send-credentials`, {
          method: "POST",
          body: JSON.stringify({
            ...(emailType ? { emailType } : {}),
            ...(officialEmail ? { officialEmail } : {}),
          }),
        });

        if (res.officialEmail) {
          setEmployees((prev) =>
            prev.map((e) => (e.id === employeeId ? { ...e, email: res.officialEmail! } : e))
          );
        }

        if (res.sent) {
          toast.success(`Activation link emailed to ${res.recipient} (${res.employeeCode}) via ${res.mode.toUpperCase()}.`);
          return true;
        }
        toast.error(res.reason || `Could not deliver activation email to ${res.recipient}.`);
        return false;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to dispatch credentials email.";
        toast.error(msg);
        return false;
      }
    },
    [toast]
  );

  const sendBulkCredentials = useCallback(
    async (mode: "pending" | "all" = "pending", employeeIds?: string[]): Promise<boolean> => {
      try {
        const res = await apiRequest<{
          totalEligible: number;
          sentCount: number;
          failedCount: number;
        }>("/employees/send-credentials-bulk", {
          method: "POST",
          body: JSON.stringify({ mode, employeeIds }),
        });

        if (res.totalEligible === 0) {
          toast.info("No pending or never-logged-in employees found for activation invite dispatch.");
          return true;
        }
        if (res.failedCount === 0) {
          toast.success(`Activation links emailed to ${res.sentCount} of ${res.totalEligible} employees.`);
          return true;
        }
        toast.warning(`Dispatched ${res.sentCount}/${res.totalEligible} activation emails (${res.failedCount} failed).`);
        return res.sentCount > 0;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Bulk credential dispatch failed.";
        toast.error(msg);
        return false;
      }
    },
    [toast]
  );

  // --- PERFORMANCE & DYNAMIC APPRAISAL MODULE ---
  const createKraTemplate = useCallback(async (template: Omit<KraTemplate, "id" | "createdAt" | "updatedAt">): Promise<KraTemplate | null> => {
    try {
      const created = await apiRequest<KraTemplate>("/appraisals/templates", {
        method: "POST",
        body: JSON.stringify(template),
      });
      setKraTemplates((prev) => {
        const next = [created, ...prev];
        storage.set("ga_hrms_kra_templates", next);
        return next;
      });
      toast?.success(`KRA template "${created.name}" created.`);
      return created;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to create KRA template.");
      return null;
    }
  }, [toast]);

  const updateKraTemplate = useCallback(async (id: string, updates: Partial<KraTemplate>): Promise<KraTemplate | null> => {
    try {
      const updated = await apiRequest<KraTemplate>(`/appraisals/templates/${id}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });
      setKraTemplates((prev) => {
        const next = prev.map((t) => (t.id === id ? updated : t));
        storage.set("ga_hrms_kra_templates", next);
        return next;
      });
      toast?.success(`KRA template "${updated.name}" updated.`);
      return updated;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to update KRA template.");
      return null;
    }
  }, [toast]);

  const duplicateKraTemplate = useCallback(async (id: string): Promise<KraTemplate | null> => {
    try {
      const copy = await apiRequest<KraTemplate>(`/appraisals/templates/${id}/duplicate`, {
        method: "POST",
      });
      setKraTemplates((prev) => {
        const next = [copy, ...prev];
        storage.set("ga_hrms_kra_templates", next);
        return next;
      });
      toast?.success(`Duplicated template as "${copy.name}".`);
      return copy;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to duplicate KRA template.");
      return null;
    }
  }, [toast]);

  const deleteKraTemplate = useCallback(async (id: string): Promise<boolean> => {
    try {
      await apiRequest(`/appraisals/templates/${id}`, { method: "DELETE" });
      setKraTemplates((prev) => {
        const next = prev.filter((t) => t.id !== id);
        storage.set("ga_hrms_kra_templates", next);
        return next;
      });
      toast?.success("KRA template deleted.");
      return true;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to delete KRA template.");
      return false;
    }
  }, [toast]);

  const createAppraisalCycle = useCallback((cycle: Omit<AppraisalCycle, "id" | "createdAt">) => {
    const newCycle: AppraisalCycle = {
      ...cycle,
      id: `cycle-${Date.now()}`,
      createdAt: new Date().toISOString().split("T")[0],
    };

    const updatedCycles = [newCycle, ...appraisalCycles];
    setAppraisalCycles(updatedCycles);
    storage.set("ga_hrms_appraisal_cycles", updatedCycles);

    void (async () => {
      try {
        const createdCycle = await apiRequest<AppraisalCycle>("/appraisals/cycles", {
          method: "POST",
          body: JSON.stringify(cycle),
        });
        const records = await apiRequest<EmployeeAppraisalRecord[]>("/appraisals/records");
        setAppraisalCycles((prev) => {
          const next = [createdCycle, ...prev.filter((c) => c.id !== newCycle.id && c.id !== createdCycle.id)];
          storage.set("ga_hrms_appraisal_cycles", next);
          return next;
        });
        setEmployeeAppraisals(records || []);
        storage.set("ga_hrms_employee_appraisals", records || []);
        toast?.success(`Appraisal cycle "${createdCycle.name}" created.`);
      } catch (err: any) {
        toast?.error(err?.message || "Failed to create appraisal cycle on server.");
      }
    })();

    return newCycle;
  }, [appraisalCycles, toast]);

  const updateCycleStatus = useCallback(async (cycleId: string, status: AppraisalCycleStatus): Promise<void> => {
    try {
      const updatedCycle = await apiRequest<AppraisalCycle>(`/appraisals/cycles/${cycleId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setAppraisalCycles((prev) => {
        const next = prev.map((c) => (c.id === cycleId ? updatedCycle : c));
        storage.set("ga_hrms_appraisal_cycles", next);
        return next;
      });
      if (status === "ACTIVE") {
        const records = await apiRequest<EmployeeAppraisalRecord[]>("/appraisals/records");
        setEmployeeAppraisals(records || []);
        storage.set("ga_hrms_employee_appraisals", records || []);
      }
      toast?.success(`Cycle status updated to ${status}.`);
    } catch (err: any) {
      toast?.error(err?.message || "Failed to update cycle status.");
    }
  }, [toast]);

  const saveKraAssignment = useCallback(async (payload: {
    employeeId: string;
    cycleId: string;
    items: KraKpiItem[];
    status: KraAssignmentStatus;
    templateId?: string | null;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
  }): Promise<boolean> => {
    try {
      const saved = await apiRequest<EmployeeKraAssignment>("/appraisals/kra-assignments", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setKraAssignments((prev) => {
        const exists = prev.some((k) => k.id === saved.id || (k.employeeId === saved.employeeId && k.cycleId === saved.cycleId));
        const next = exists
          ? prev.map((k) => (k.id === saved.id || (k.employeeId === saved.employeeId && k.cycleId === saved.cycleId) ? saved : k))
          : [saved, ...prev];
        storage.set("ga_hrms_kra_assignments", next);
        return next;
      });
      toast?.success(payload.status === "PUBLISHED" ? "KRA assignment published." : "KRA draft saved.");
      return true;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to save KRA assignment.");
      return false;
    }
  }, [toast]);

  const reviseKraAssignment = useCallback(async (payload: {
    employeeId: string;
    cycleId: string;
    items: KraKpiItem[];
    reason: string;
    publish?: boolean;
  }): Promise<boolean> => {
    try {
      const revised = await apiRequest<EmployeeKraAssignment>("/appraisals/kra-assignments/revise", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setKraAssignments((prev) => {
        const next = prev.map((k) => (k.id === revised.id ? revised : k));
        storage.set("ga_hrms_kra_assignments", next);
        return next;
      });
      toast?.success(`KRA revised to v${revised.version || 2}.`);
      return true;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to revise KRA assignment.");
      return false;
    }
  }, [toast]);

  const acknowledgeKraAssignment = useCallback(async (cycleId: string): Promise<boolean> => {
    try {
      const updated = await apiRequest<EmployeeKraAssignment>("/appraisals/kra-assignments/acknowledge", {
        method: "POST",
        body: JSON.stringify({ cycleId }),
      });
      setKraAssignments((prev) => {
        const next = prev.map((k) => (k.id === updated.id ? updated : k));
        storage.set("ga_hrms_kra_assignments", next);
        return next;
      });
      toast?.success("KRA objectives acknowledged and locked.");
      return true;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to acknowledge KRA.");
      return false;
    }
  }, [toast]);

  const clarifyKraAssignment = useCallback(async (cycleId: string, note: string): Promise<boolean> => {
    try {
      const updated = await apiRequest<EmployeeKraAssignment>("/appraisals/kra-assignments/clarify", {
        method: "POST",
        body: JSON.stringify({ cycleId, note }),
      });
      setKraAssignments((prev) => {
        const next = prev.map((k) => (k.id === updated.id ? updated : k));
        storage.set("ga_hrms_kra_assignments", next);
        return next;
      });
      toast?.success("Clarification request sent to your reporting manager & HR.");
      return true;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to submit clarification request.");
      return false;
    }
  }, [toast]);

  const assignEmployeeKra = useCallback((employeeId: string, cycleId: string, item: Omit<KraKpiItem, "id" | "assignedDate">) => {
    const newItem: KraKpiItem = {
      ...item,
      id: `kra-${Date.now()}`,
      assignedDate: new Date().toISOString().split("T")[0],
    };
    const existing = kraAssignments.find((k) => k.employeeId === employeeId && k.cycleId === cycleId);
    const nextItems = existing ? [...existing.items, newItem] : [newItem];
    void saveKraAssignment({
      employeeId,
      cycleId,
      items: nextItems,
      status: "DRAFT",
    });
  }, [kraAssignments, saveKraAssignment]);

  const submitAppraisalStep = useCallback(async (recordId: string, assessment: Omit<AppraisalAssessment, "id" | "submittedAt">): Promise<boolean> => {
    try {
      const saved = await apiRequest<EmployeeAppraisalRecord>(`/appraisals/records/${recordId}/submit-step`, {
        method: "POST",
        body: JSON.stringify(assessment),
      });
      setEmployeeAppraisals((prev) => {
        const next = prev.map((r) => (r.id === recordId ? saved : r));
        storage.set("ga_hrms_employee_appraisals", next);
        return next;
      });
      toast?.success(`${assessment.levelLabel} submitted successfully.`);
      return true;
    } catch (err: any) {
      if (err && typeof err.status === "number" && (err.status === 400 || err.status === 403 || err.status === 409)) {
        toast?.error(err.message || "Submission blocked by workflow validation.");
        return false;
      }
      // Local fallback only when backend is unreachable or record is seed-only (404)
      const now = new Date().toISOString();
      const target = employeeAppraisals.find((r) => r.id === recordId);
      if (target) {
        const isLvl1Mgr =
          assessment.stageRole === "MANAGER" &&
          (assessment.levelLabel === "Level 1 Manager" || assessment.stepOrder === 2);
        const hasSelf = target.assessments.some((a) => a.stageRole === "EMPLOYEE");
        if (assessment.stageRole === "MANAGER" && !hasSelf) {
          toast?.error("Employee must submit self-assessment before manager evaluation.");
          return false;
        }
        if (
          isLvl1Mgr &&
          (!target.meetingDetails?.report?.confirmed ||
            (!target.meetingDetails.report.notesOrTranscript?.trim() && !target.meetingDetails.report.fileName))
        ) {
          toast?.error("Level 1 Manager must submit the discussion meeting report or Teams transcript first.");
          return false;
        }
      }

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
          ...(assessment.stageRole === "EMPLOYEE" ? { selfAssessmentDraft: undefined } : {}),
          auditLogs: [
            ...rec.auditLogs,
            { id: `aud-${Date.now()}`, action: `${assessment.levelLabel} Submitted`, actorName: assessment.reviewerName, timestamp: now },
          ],
        };
      });
      setEmployeeAppraisals(updated);
      storage.set("ga_hrms_employee_appraisals", updated);
      toast?.success(`${assessment.levelLabel} submitted successfully.`);
      return true;
    }
  }, [employeeAppraisals, toast]);

  const saveSelfAssessmentDraft = useCallback(async (recordId: string, draft: SelfAssessmentFormResponse): Promise<void> => {
    const now = new Date().toISOString();
    const draftWithTs = { ...draft, lastSavedAt: now };
    const updated = employeeAppraisals.map((rec) =>
      rec.id === recordId ? { ...rec, selfAssessmentDraft: draftWithTs } : rec
    );
    setEmployeeAppraisals(updated);
    storage.set("ga_hrms_employee_appraisals", updated);
    try {
      await apiRequest(`/appraisals/records/${recordId}`, {
        method: "PATCH",
        body: JSON.stringify({ selfAssessmentDraft: draftWithTs }),
      });
    } catch {
      // Local fallback persisted
    }
    toast?.success("Self-assessment draft saved.");
  }, [employeeAppraisals, toast]);

  const reopenSelfAssessment = useCallback(async (recordId: string, _actorName: string, reason = "Reopened for authorized correction", targetStepOrder = 1): Promise<boolean> => {
    try {
      const updated = await apiRequest<EmployeeAppraisalRecord>(`/appraisals/records/${recordId}/reopen`, {
        method: "POST",
        body: JSON.stringify({ reason, targetStepOrder }),
      });
      setEmployeeAppraisals((prev) => {
        const next = prev.map((r) => (r.id === recordId ? updated : r));
        storage.set("ga_hrms_employee_appraisals", next);
        return next;
      });
      toast?.success("Assessment reopened successfully.");
      return true;
    } catch (err: any) {
      toast?.error(err?.message || "Failed to reopen assessment.");
      return false;
    }
  }, [toast]);

  const saveMeetingDetails = useCallback(async (recordId: string, details: Partial<AppraisalMeetingDetails> & { actorName?: string }): Promise<boolean> => {
    try {
      const saved = await apiRequest<EmployeeAppraisalRecord>(`/appraisals/records/${recordId}/meeting`, {
        method: "PATCH",
        body: JSON.stringify(details),
      });
      setEmployeeAppraisals((prev) => {
        const next = prev.map((r) => (r.id === recordId ? saved : r));
        storage.set("ga_hrms_employee_appraisals", next);
        return next;
      });
      toast?.success(details.report ? "Discussion meeting report saved." : "Meeting details updated.");
      return true;
    } catch (err: any) {
      if (err && typeof err.status === "number" && (err.status === 400 || err.status === 403)) {
        toast?.error(err.message || "Invalid meeting details.");
        return false;
      }
      const now = new Date().toISOString();
      const updated = employeeAppraisals.map((rec) => {
        if (rec.id !== recordId) return rec;
        const nextMeeting: AppraisalMeetingDetails = {
          meetingStatus: details.report ? "REPORT_SUBMITTED" : details.meetingStatus || rec.meetingDetails?.meetingStatus || "NOT_SCHEDULED",
          teamsMeetingUrl: details.teamsMeetingUrl ?? rec.meetingDetails?.teamsMeetingUrl,
          scheduledAt: details.scheduledAt ?? rec.meetingDetails?.scheduledAt,
          completedAt: details.completedAt ?? rec.meetingDetails?.completedAt,
          report: details.report
            ? { ...details.report, submittedBy: details.actorName || "Reporting Manager", submittedAt: now }
            : rec.meetingDetails?.report,
        };
        return {
          ...rec,
          meetingDetails: nextMeeting,
          auditLogs: [
            ...rec.auditLogs,
            {
              id: `aud-${Date.now()}`,
              action: details.report ? "Discussion Meeting Report Submitted" : "Discussion Meeting Updated",
              actorName: details.actorName || "Reporting Manager",
              timestamp: now,
            },
          ],
        };
      });
      setEmployeeAppraisals(updated);
      storage.set("ga_hrms_employee_appraisals", updated);
      toast?.success(details.report ? "Discussion meeting report saved." : "Meeting details updated.");
      return true;
    }
  }, [employeeAppraisals, toast]);

  const submitHrEvaluation = useCallback((recordId: string, evaluation: Omit<AppraisalHrEvaluation, "evaluatedAt">) => {
    const now = new Date().toISOString();
    let patchBody: Record<string, unknown> | null = null;
    const updated = employeeAppraisals.map((rec) => {
      if (rec.id !== recordId) return rec;
      const hrStep = rec.workflowSteps.find((s) => s.stageRole === "HR");
      const updatedSteps = rec.workflowSteps.map((s) => {
        if (s.stageRole === "HR") return { ...s, status: "SUBMITTED" as const, submittedAt: now };
        if (hrStep && s.stepOrder === hrStep.stepOrder + 1) return { ...s, status: "ACTIVE" as const };
        return s;
      });
      const nextActive = updatedSteps.find((s) => s.status === "ACTIVE");
      const nextRec = {
        ...rec,
        workflowSteps: updatedSteps,
        hrEvaluation: { ...evaluation, evaluatedAt: now },
        status: getStatusForActiveStep(nextActive),
        auditLogs: [
          ...rec.auditLogs,
          { id: `aud-${Date.now()}`, action: "HR Evaluation Completed", actorName: evaluation.evaluatedBy, timestamp: now },
        ],
      };
      patchBody = {
        workflowSteps: nextRec.workflowSteps,
        hrEvaluation: nextRec.hrEvaluation,
        status: nextRec.status,
        auditLogs: nextRec.auditLogs,
      };
      return nextRec;
    });
    setEmployeeAppraisals(updated);
    storage.set("ga_hrms_employee_appraisals", updated);
    if (patchBody) {
      void apiRequest(`/appraisals/records/${recordId}`, {
        method: "PATCH",
        body: JSON.stringify(patchBody),
      }).catch(() => {});
    }
    toast?.success("HR Evaluation saved and forwarded to Final Management.");
  }, [employeeAppraisals, toast]);

  const submitFinalDecision = useCallback((recordId: string, decision: Omit<AppraisalFinalDecision, "decidedAt">) => {
    const now = new Date().toISOString();
    let patchBody: Record<string, unknown> | null = null;
    const updated = employeeAppraisals.map((rec) => {
      if (rec.id !== recordId) return rec;
      const updatedSteps = rec.workflowSteps.map((s) =>
        s.stageRole === "MANAGEMENT"
          ? { ...s, status: (decision.decision === "APPROVED" ? "SUBMITTED" : "RETURNED") as any, submittedAt: now }
          : s
      );
      const nextRec = {
        ...rec,
        workflowSteps: updatedSteps,
        finalDecision: { ...decision, decidedAt: now },
        status: decision.decision === "APPROVED" ? ("APPROVED" as const) : ("RETURNED" as const),
        auditLogs: [
          ...rec.auditLogs,
          { id: `aud-${Date.now()}`, action: `Management ${decision.decision}`, actorName: decision.decidedBy, timestamp: now },
        ],
      };
      patchBody = {
        workflowSteps: nextRec.workflowSteps,
        finalDecision: nextRec.finalDecision,
        status: nextRec.status,
        auditLogs: nextRec.auditLogs,
      };
      return nextRec;
    });
    setEmployeeAppraisals(updated);
    storage.set("ga_hrms_employee_appraisals", updated);
    if (patchBody) {
      void apiRequest(`/appraisals/records/${recordId}`, {
        method: "PATCH",
        body: JSON.stringify(patchBody),
      }).catch(() => {});
    }
    toast?.success(`Appraisal ${decision.decision.toLowerCase()} by Management.`);
  }, [employeeAppraisals, toast]);

  const publishAppraisal = useCallback((recordId: string, actorName: string) => {
    const now = new Date().toISOString();
    let patchBody: Record<string, unknown> | null = null;
    const updated = employeeAppraisals.map((rec) => {
      if (rec.id !== recordId) return rec;
      const nextRec = {
        ...rec,
        status: "PUBLISHED" as const,
        publishedAt: now,
        auditLogs: [
          ...rec.auditLogs,
          { id: `aud-${Date.now()}`, action: "Final Appraisal Published to Employee", actorName, timestamp: now },
        ],
      };
      patchBody = {
        status: nextRec.status,
        publishedAt: nextRec.publishedAt,
        auditLogs: nextRec.auditLogs,
      };
      return nextRec;
    });
    setEmployeeAppraisals(updated);
    storage.set("ga_hrms_employee_appraisals", updated);
    if (patchBody) {
      void apiRequest(`/appraisals/records/${recordId}`, {
        method: "PATCH",
        body: JSON.stringify(patchBody),
      }).catch(() => {});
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
      isAttendanceLoading,
      isHydrating,
      regularizations,
      leaveTypes,
      leaveBalances,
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
      kraTemplates,
      appraisalCycles,
      kraAssignments,
      employeeAppraisals,
      createKraTemplate,
      updateKraTemplate,
      duplicateKraTemplate,
      deleteKraTemplate,
      createAppraisalCycle,
      updateCycleStatus,
      assignEmployeeKra,
      saveKraAssignment,
      reviseKraAssignment,
      acknowledgeKraAssignment,
      clarifyKraAssignment,
      submitAppraisalStep,
      saveSelfAssessmentDraft,
      reopenSelfAssessment,
      saveMeetingDetails,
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
      uploadEmployeeDocumentFile,
      removeCandidateDocument,
      sendEmployeeCredentials,
      sendBulkCredentials,
      addEmployee,
      updateEmployee,
      confirmProbation,
      updateEmployeeStatus,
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
      deleteShift,
      addHoliday,
      updateHoliday,
      deleteHoliday,
      applyLeave,
      approveLeave,
      rejectLeave,
      applyRegularization,
      approveRegularization,
      rejectRegularization,
      punchAttendance,
      punchGeoSelfieAttendance,
      loadAttendanceMonth,
      refreshAttendance,
      refreshLeaves,
      refreshNotifications,
      refreshCoreData,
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
    }),
    [
      company,
      employees,
      departments,
      designations,
      branches,
      attendance,
      isAttendanceLoading,
      isHydrating,
      regularizations,
      leaveTypes,
      leaveBalances,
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
      kraTemplates,
      appraisalCycles,
      kraAssignments,
      employeeAppraisals,
      createKraTemplate,
      updateKraTemplate,
      duplicateKraTemplate,
      deleteKraTemplate,
      createAppraisalCycle,
      updateCycleStatus,
      assignEmployeeKra,
      saveKraAssignment,
      reviseKraAssignment,
      acknowledgeKraAssignment,
      clarifyKraAssignment,
      submitAppraisalStep,
      saveSelfAssessmentDraft,
      reopenSelfAssessment,
      saveMeetingDetails,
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
      uploadEmployeeDocumentFile,
      removeCandidateDocument,
      sendEmployeeCredentials,
      sendBulkCredentials,
      addEmployee,
      updateEmployee,
      confirmProbation,
      updateEmployeeStatus,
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
      deleteShift,
      addHoliday,
      updateHoliday,
      deleteHoliday,
      applyLeave,
      approveLeave,
      rejectLeave,
      applyRegularization,
      approveRegularization,
      rejectRegularization,
      punchAttendance,
      punchGeoSelfieAttendance,
      loadAttendanceMonth,
      refreshAttendance,
      refreshLeaves,
      refreshNotifications,
      refreshCoreData,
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
