import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  Building2,
  Briefcase,
  MapPin,
  Clock,
  ShieldCheck,
  CreditCard,
  Coins,
  FileText,
  CalendarCheck2,
  Receipt,
  Download,
  Upload,
  Edit,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  Info,
  Sun,
  Moon,
  UserCheck,
  KeyRound,
  RefreshCw,
  Copy,
  Calculator,
  Camera,
  Trash2,
  Loader2,
} from "lucide-react";
import {
  BonusFrequency,
  CtcCalculatorModal,
  estimateMonthlyGrossFromAnnualCtc,
} from "./CtcCalculatorModal";
import { apiRequest } from "../../lib/apiClient";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { getSeniorManagerCandidates, getLeaderDisplayLabel } from "../../lib/orgUtils";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { Tabs, TabList, TabTrigger, TabContent } from "../../components/ui/Tabs";
import { Modal } from "../../components/ui/Modal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Input } from "../../components/ui/Input";
import { DocumentUploadModal } from "../../components/documents/DocumentUploadModal";
import { DocumentPreviewModal } from "../../components/documents/DocumentPreviewModal";
import {
  MANDATORY_CHECKLIST,
  getCategoryMeta,
  getDownloadUrl,
  getExpiryState,
  getSubtypeLabel,
  hasRealFile,
  shortFileFormat,
} from "../../lib/documentCatalog";
import { AuditLog, EmployeeDocument } from "../../types/hrms";
import { calculateSalaryComponents, formatDate, formatINR, formatTime } from "../../lib/utils";
import { useToast } from "../../lib/toastContext";

export function EmployeeProfilePage() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return (
      localStorage.getItem("ga_hrms_theme") === "dark" ||
      document.documentElement.classList.contains("dark")
    );
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    localStorage.setItem("ga_hrms_theme", isDark ? "dark" : "light");
  }, [isDark]);

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isAdminResetModalOpen, setIsAdminResetModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const renderEyeToggle = (visible: boolean, onToggle: () => void, label: string) => (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? `Hide ${label}` : `Show ${label}`}
      className="text-[#697586] hover:text-[#1B2430] transition-colors focus:outline-none"
    >
      {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  );

  const getPasswordStrength = (pw: string) => {
    if (!pw) return null;
    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (pw.length < 8) return { label: "Too short (min 8 chars)", color: "bg-[#C62828]", text: "text-[#C62828]", width: "w-1/4" };
    if (score <= 2) return { label: "Fair", color: "bg-amber-500", text: "text-amber-600", width: "w-2/4" };
    if (score === 3) return { label: "Good", color: "bg-[#1F8476]", text: "text-[#1F8476]", width: "w-3/4" };
    return { label: "Strong", color: "bg-emerald-600", text: "text-emerald-600", width: "w-full" };
  };

  const generateTempPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
    let pwd = "";
    for (let i = 0; i < 12; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(pwd);
    setConfirmPassword(pwd);
    setShowNewPassword(true);
    setShowConfirmPassword(true);
  };
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "overview";
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const toastSuccess = toast.success;
  const toastError = toast.error;

  const {
    employees,
    departments,
    designations,
    branches,
    shifts,
    attendance,
    leaveRequests,
    leaveTypes,
    leaveBalances,
    salaryStructures,
    payroll,
    documents,
    updateEmployee,
    updateEmployeeStatus,
    confirmProbation,
    uploadDocument,
    uploadEmployeeDocumentFile,
  } = useHrms();

  const employee = employees.find((e) => e.id === id || e.employeeCode === id) || employees[0];
  const [isEditOpen, setIsEditOpen] = useState(false);

  // Edit form state
  const [editSalutation, setEditSalutation] = useState<string>(employee?.salutation || "");
  const [editFirstName, setEditFirstName] = useState(employee?.firstName || "");
  const [editLastName, setEditLastName] = useState(employee?.lastName || "");
  const [editGender, setEditGender] = useState<string>(employee?.gender || "");
  const [editPhone, setEditPhone] = useState(employee?.phone || "");
  const [editEmail, setEditEmail] = useState(employee?.email || "");
  const [editPersonalEmail, setEditPersonalEmail] = useState(employee?.personalEmail || "");
  const [editDob, setEditDob] = useState(employee?.dob || "");
  const [editBloodGroup, setEditBloodGroup] = useState(employee?.bloodGroup || "");
  const [editMaritalStatus, setEditMaritalStatus] = useState(employee?.maritalStatus || "");
  const [editCurrentAddress, setEditCurrentAddress] = useState(employee?.presentAddress || "");
  const [editPermanentAddress, setEditPermanentAddress] = useState(employee?.permanentAddress || "");
  const [editEmergencyName, setEditEmergencyName] = useState(employee?.emergencyContactName || "");
  const [editEmergencyPhone, setEditEmergencyPhone] = useState(employee?.emergencyContactPhone || "");
  const [editPan, setEditPan] = useState(employee?.pan || "");
  const [editAadhaar, setEditAadhaar] = useState(employee?.aadhaar || "");
  const [editUan, setEditUan] = useState(employee?.uan || "");
  const [editBankName, setEditBankName] = useState(employee?.bankName || "");
  const [editBankAccount, setEditBankAccount] = useState(employee?.accountNumber || "");
  const [editIfsc, setEditIfsc] = useState(employee?.ifscCode || "");
  const [editCtc, setEditCtc] = useState(employee?.monthlyCtc || 100000);
  const [editAnnualCtc, setEditAnnualCtc] = useState(
    employee?.annualCtc || (employee?.monthlyCtc ? employee.monthlyCtc * 12 : 0)
  );
  const [editPliAmount, setEditPliAmount] = useState<number>(
    employee?.performanceBonusAmount || 0
  );
  const [editPliFrequency, setEditPliFrequency] = useState<BonusFrequency>(
    (employee?.performanceBonusFrequency as BonusFrequency) || "YEARLY"
  );
  const [editJoiningBonusAmount, setEditJoiningBonusAmount] = useState<number>(
    employee?.joiningBonusAmount || 0
  );
  const [editJoiningBonusFrequency, setEditJoiningBonusFrequency] = useState<BonusFrequency>(
    (employee?.joiningBonusFrequency as BonusFrequency) || "YEARLY"
  );
  const [editAutoPresent, setEditAutoPresent] = useState<boolean>(
    Boolean(employee?.autoPresent)
  );
  const [editMonthlyGross, setEditMonthlyGross] = useState<number | null>(null);
  const [isCtcCalculatorOpen, setIsCtcCalculatorOpen] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [editDeptId, setEditDeptId] = useState(employee?.departmentId || "");
  const [editDesigId, setEditDesigId] = useState(employee?.designationId || "");
  const [editBranchId, setEditBranchId] = useState(employee?.branchId || "");
  const [editManagerId, setEditManagerId] = useState(employee?.managerId || "");
  const [editSecondaryManagerId, setEditSecondaryManagerId] = useState(
    employee?.secondaryManagerId || ""
  );

  const [pendingExitStatus, setPendingExitStatus] = useState<"NOTICE_PERIOD" | "RESIGNED" | "TERMINATED" | "EXITED" | null>(null);
  const [exitReason, setExitReason] = useState("");
  const [exitLastWorkingDay, setExitLastWorkingDay] = useState("");

  const [isAddEduOpen, setIsAddEduOpen] = useState(false);
  const [eduClass, setEduClass] = useState("");
  const [eduSchool, setEduSchool] = useState("");
  const [eduField, setEduField] = useState("");
  const [eduYear, setEduYear] = useState("");

  const eduErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    if (eduClass.trim().length < 2 || eduClass.trim().length > 60) {
      errs.educationClass = "2–60 characters required.";
    }
    if (eduSchool.trim().length < 2 || eduSchool.trim().length > 100) {
      errs.schoolUniversity = "2–100 characters required.";
    }
    if (eduField.trim().length < 2 || eduField.trim().length > 80) {
      errs.boardStudyField = "2–80 characters required.";
    }
    const y = Number(eduYear);
    if (!/^[0-9]{4}$/.test(eduYear.trim()) || y < 1950 || y > 2030) {
      errs.year = "Enter a valid 4-digit year (1950–2030).";
    }
    return errs;
  }, [eduClass, eduSchool, eduField, eduYear]);

  const handleAddEducation = (e: React.FormEvent) => {
    e.preventDefault();
    if (Object.keys(eduErrors).length > 0 || !employee) return;
    const nextEdu = [
      ...(employee.educationDetails || []),
      {
        id: `edu-${Date.now()}`,
        educationClass: eduClass.trim(),
        schoolUniversity: eduSchool.trim(),
        boardStudyField: eduField.trim(),
        year: eduYear.trim(),
      },
    ];
    updateEmployee(employee.id, { educationDetails: nextEdu });
    toastSuccess("Educational qualification added.");
    setEduClass("");
    setEduSchool("");
    setEduField("");
    setEduYear("");
    setIsAddEduOpen(false);
  };

  const [isUploadDocModalOpen, setIsUploadDocModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<EmployeeDocument | null>(null);
  const [profileDocsOverride, setProfileDocsOverride] = useState<EmployeeDocument[] | null>(null);
  const [profileTab, setProfileTab] = useState<string>(initialTab);
  const [empLogs, setEmpLogs] = useState<AuditLog[]>([]);
  const [isEmpLogsLoading, setIsEmpLogsLoading] = useState(false);

  useEffect(() => {
    setProfileTab(initialTab);
  }, [id, initialTab]);

  useEffect(() => {
    if (!employee) return;
    let cancelled = false;
    setProfileDocsOverride(null);
    apiRequest<EmployeeDocument[]>(`/employees/documents?employeeId=${encodeURIComponent(employee.id)}`)
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) {
          setProfileDocsOverride(rows);
        }
      })
      .catch(() => {
        // Keep context fallback silently if manager lacks permission for another employee
      });
    return () => {
      cancelled = true;
    };
  }, [employee?.id]);

  useEffect(() => {
    if (!employee) return;
    const role = user?.role || "EMPLOYEE";
    const self =
      user?.employeeId === employee.id ||
      user?.employeeId === employee.employeeCode;
    const mgr = role === "MANAGER";
    const curEmp = employees.find(
      (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
    );
    const mgrOfTarget =
      mgr &&
      (employee.managerId === curEmp?.id ||
        employee.managerId === user?.employeeId ||
        (curEmp && employee.departmentId === curEmp.departmentId && !self));

    if (role === "EMPLOYEE" && !self) {
      navigate("/dashboard", { replace: true });
    } else if (mgr && !self && !mgrOfTarget) {
      navigate("/people/employees", { replace: true });
    }
  }, [employee, employees, user, navigate]);

  const isAdminViewer = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

  const profileErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    const nameRegex = /^[A-Za-z\s.'-]+$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneDigits = editPhone.replace(/^\+91/, "").replace(/\D/g, "");
    const emergDigits = editEmergencyPhone.replace(/^\+91/, "").replace(/\D/g, "");

    if (isAdminViewer) {
      const fn = editFirstName.trim();
      const ln = editLastName.trim();
      if (fn.length < 2 || fn.length > 50 || !nameRegex.test(fn)) {
        errs.firstName = "2–50 letters only (spaces, ., ', - allowed).";
      }
      if (ln.length < 2 || ln.length > 50 || !nameRegex.test(ln)) {
        errs.lastName = "2–50 letters only (spaces, ., ', - allowed).";
      }
      if (!emailRegex.test(editEmail.trim()) || editEmail.trim().length > 100) {
        errs.email = "Enter a valid work email (max 100 chars).";
      }
      if (Number(editCtc) < 0 || Number(editCtc) > 10000000 || Number.isNaN(Number(editCtc))) {
        errs.ctc = "Monthly CTC must be between 0 and 1,00,00,000.";
      }
      if (editPan.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(editPan.trim())) {
        errs.pan = "PAN must be 10 chars (e.g. ABCDE1234F).";
      }
      if (editAadhaar.trim() && !/^[0-9]{12}$/.test(editAadhaar.trim())) {
        errs.aadhaar = "Aadhaar must be exactly 12 digits.";
      }
      if (editUan.trim() && !/^[0-9]{12}$/.test(editUan.trim())) {
        errs.uan = "UAN must be exactly 12 digits.";
      }
      if (editBankName.trim() && (editBankName.trim().length < 2 || editBankName.trim().length > 80 || !/^[A-Za-z0-9\s.&'-]+$/.test(editBankName.trim()))) {
        errs.bankName = "Bank name must be 2–80 valid characters.";
      }
      if (editBankAccount.trim() && !/^[0-9]{9,18}$/.test(editBankAccount.trim())) {
        errs.bankAccount = "Account number must be 9–18 digits.";
      }
      if (editIfsc.trim() && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(editIfsc.trim())) {
        errs.ifsc = "IFSC must be 11 chars (e.g. HDFC0001234).";
      }
    }

    if (phoneDigits.length !== 10) {
      errs.phone = "Phone number must be 10 digits.";
    }
    if (editPersonalEmail.trim() && (!emailRegex.test(editPersonalEmail.trim()) || editPersonalEmail.trim().length > 100)) {
      errs.personalEmail = "Enter a valid personal email (max 100 chars).";
    }
    if (editCurrentAddress.trim() && (editCurrentAddress.trim().length < 5 || editCurrentAddress.trim().length > 250)) {
      errs.currentAddress = "Current address must be 5–250 characters.";
    }
    if (editPermanentAddress.trim() && (editPermanentAddress.trim().length < 5 || editPermanentAddress.trim().length > 250)) {
      errs.permanentAddress = "Permanent address must be 5–250 characters.";
    }
    if (editEmergencyName.trim() && (editEmergencyName.trim().length < 2 || editEmergencyName.trim().length > 60 || !nameRegex.test(editEmergencyName.trim()))) {
      errs.emergencyName = "2–60 letters only.";
    }
    if (editEmergencyPhone.trim() && emergDigits.length !== 10) {
      errs.emergencyPhone = "Emergency phone must be 10 digits.";
    }
    return errs;
  }, [
    isAdminViewer,
    editFirstName,
    editLastName,
    editEmail,
    editPhone,
    editPersonalEmail,
    editCurrentAddress,
    editPermanentAddress,
    editEmergencyName,
    editEmergencyPhone,
    editCtc,
    editPan,
    editAadhaar,
    editUan,
    editBankName,
    editBankAccount,
    editIfsc,
  ]);

  const hasProfileErrors = Object.keys(profileErrors).length > 0;

  if (!employee) {
    return (
      <div className="py-12 text-center bg-white rounded-xl border border-[#DDE3EA]">
        <p className="text-sm text-[#697586]">Employee record not found.</p>
        <Button
          onClick={() => navigate("/people/employees")}
          className="mt-4 bg-[#111312] hover:bg-[#16665b] text-white"
        >
          Back to Directory
        </Button>
      </div>
    );
  }

  // Role and relationship permissions
  const viewerRole = user?.role || "EMPLOYEE";
  const isAdmin = viewerRole === "SUPER_ADMIN" || viewerRole === "HR_ADMIN";
  const isManager = viewerRole === "MANAGER";
  const isSelf =
    user?.employeeId === employee.id ||
    user?.employeeId === employee.employeeCode;

  // Check if viewer is manager of target employee
  const currentEmployee = employees.find(
    (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
  );
  const isManagerOfTarget =
    isManager &&
    (employee.managerId === currentEmployee?.id ||
      employee.managerId === user?.employeeId ||
      (currentEmployee &&
        employee.departmentId === currentEmployee.departmentId &&
        !isSelf));

  if ((viewerRole === "EMPLOYEE" && !isSelf) || (isManager && !isSelf && !isManagerOfTarget)) {
    return null;
  }

  // Access rights
  const canViewFinancials = isAdmin || isSelf;
  const canViewStatutoryIds = isAdmin || isSelf;
  const canViewPersonalDossier = isAdmin || isSelf || isManagerOfTarget;
  const canViewAttendanceLeaves = isAdmin || isSelf || isManagerOfTarget;
  const canViewDocuments = isAdmin || isSelf || isManagerOfTarget;
  const canViewActivity = isAdmin || isSelf || isManagerOfTarget;
  const canEdit = isAdmin || isSelf;

  const dept = departments.find((d) => d.id === employee.departmentId);
  const desig = designations.find((d) => d.id === employee.designationId);
  const branch = branches.find((b) => b.id === employee.branchId);
  const shift = shifts.find((s) => s.id === employee.shiftId);
  const manager = employees.find((e) => e.id === employee.managerId);
  const seniorManager = employees.find((e) => e.id === employee.secondaryManagerId);
  const salary = salaryStructures.find((s) => s.employeeId === employee.id || s.employeeId === employee.employeeCode);

  // Employee-specific records
  const empAttendance = attendance.filter(
    (a) => a.employeeId === employee.id || a.employeeId === employee.employeeCode
  );
  const empLeaves = leaveRequests.filter(
    (l) => l.employeeId === employee.id || l.employeeId === employee.employeeCode
  );
  const empPayroll = payroll.filter(
    (p) => p.employeeId === employee.id || p.employeeId === employee.employeeCode
  );
  const contextEmpDocs = documents.filter(
    (d) => d.employeeId === employee.id || d.employeeId === employee.employeeCode
  );
  const empDocs = profileDocsOverride ?? contextEmpDocs;
  const uploadedMandatoryCodes = new Set(
    empDocs.filter((d) => hasRealFile(d) && d.documentType).map((d) => d.documentType as string)
  );
  const mandatoryUploadedCount = MANDATORY_CHECKLIST.filter((m) =>
    uploadedMandatoryCodes.has(m.code)
  ).length;
  const canUploadDocForTarget = isAdmin || isSelf;

  useEffect(() => {
    if (!isAdmin || profileTab !== "activity" || !employee?.id) {
      if (!isAdmin) setEmpLogs([]);
      return;
    }
    const controller = new AbortController();
    setIsEmpLogsLoading(true);
    const params = new URLSearchParams({
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      limit: "100",
    });
    apiRequest<AuditLog[]>(`/system/audit-logs?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((rows) => setEmpLogs(Array.isArray(rows) ? rows : []))
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setEmpLogs([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsEmpLogsLoading(false);
      });
    return () => controller.abort();
  }, [isAdmin, profileTab, employee?.id, employee?.employeeCode]);

  const handleSaveProfile = () => {
    if (hasProfileErrors) return;
    const prevAnnualCtc = Math.round(employee.annualCtc || (employee.monthlyCtc || 0) * 12);
    const finalAnnualCtc = Math.round(Number(editAnnualCtc) || 0);
    const finalMonthlyCtc =
      finalAnnualCtc > 0 ? Math.round(finalAnnualCtc / 12) : Math.round(Number(editCtc) || 0);
    const ctcChanged =
      finalAnnualCtc !== prevAnnualCtc ||
      finalMonthlyCtc !== Math.round(employee.monthlyCtc || 0);
    updateEmployee(employee.id, {
      salutation: editSalutation as any,
      firstName: editFirstName.trim() || employee.firstName,
      lastName: editLastName.trim() || employee.lastName,
      gender: (editGender || undefined) as any,
      phone: editPhone.replace(/^\+91/, "").replace(/\D/g, ""),
      email: editEmail.trim(),
      personalEmail: editPersonalEmail.trim() || undefined,
      dob: editDob || undefined,
      bloodGroup: editBloodGroup || undefined,
      maritalStatus: editMaritalStatus || undefined,
      presentAddress: editCurrentAddress.trim() || undefined,
      permanentAddress: editPermanentAddress.trim() || undefined,
      emergencyContactName: editEmergencyName.trim() || undefined,
      emergencyContactPhone: editEmergencyPhone.replace(/^\+91/, "").replace(/\D/g, "") || undefined,
      ...(isAdmin
        ? {
            ...(ctcChanged
              ? {
                  monthlyCtc: finalMonthlyCtc,
                  annualCtc: finalAnnualCtc || finalMonthlyCtc * 12,
                }
              : {}),
            departmentId: editDeptId,
            designationId: editDesigId,
            branchId: editBranchId,
            managerId: editManagerId || undefined,
            secondaryManagerId: editSecondaryManagerId || null,
            autoPresent: editAutoPresent,
            ...(editPan.trim() ? { pan: editPan.trim() } : {}),
            ...(editAadhaar.trim() ? { aadhaar: editAadhaar.trim() } : {}),
            ...(editUan.trim() ? { uan: editUan.trim() } : {}),
            ...(editBankName.trim() ? { bankName: editBankName.trim() } : {}),
            ...(editBankAccount.trim() ? { accountNumber: editBankAccount.trim() } : {}),
            ...(editIfsc.trim() ? { ifscCode: editIfsc.trim() } : {}),
            performanceBonusAmount: editPliAmount > 0 ? editPliAmount : null,
            performanceBonusFrequency: editPliAmount > 0 ? editPliFrequency : null,
            joiningBonusAmount: editJoiningBonusAmount > 0 ? editJoiningBonusAmount : null,
            joiningBonusFrequency: editJoiningBonusAmount > 0 ? editJoiningBonusFrequency : null,
          }
        : {}),
    });
    setIsEditOpen(false);
  };

  // Helper for masking confidential identifiers
  const maskString = (str?: string, visibleChars = 4) => {
    if (!str) return "••••••••";
    if (str.length <= visibleChars) return "••••";
    return `•••• •••• ${str.slice(-visibleChars)}`;
  };

  return (
    <div className="space-y-6">
      {/* Back button */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/people/employees")}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#DDE3EA] text-xs font-semibold text-[#111312] hover:border-[#111312]/40 hover:text-[#111312] transition-all"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#111312]" />
          <span>Back to Employee Directory</span>
        </button>
      </div>

      {/* Privacy Guard Notice for Colleague View */}
      {!isSelf && !isAdmin && !isManagerOfTarget && (
        <div className="p-4 bg-[#FEF7E0]/70 border border-[#FEEFC3] rounded-3xl flex items-center gap-3 text-xs text-[#111312]">
          <Lock className="w-4 h-4 text-[#E69F00] shrink-0" />
          <span>
            <strong>Colleague Directory Privacy Guard:</strong> Sensitive financial compensation, statutory ID proofs, personal home addresses, and leave histories are confidential and hidden in this view.
          </span>
        </div>
      )}

      {/* Profile Header Banner */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative group shrink-0">
              {employee.avatar ? (
                <img
                  src={employee.avatar}
                  alt={`${employee.firstName} ${employee.lastName}`}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-[#DDE3EA] shadow-xs"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-[#111312]/10 text-[#111312] flex items-center justify-center font-bold text-2xl border-2 border-[#DDE3EA]">
                  {employee.firstName?.[0]}
                </div>
              )}
              {isUploadingAvatar && (
                <div className="absolute inset-0 rounded-2xl bg-black/45 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-white animate-spin" />
                </div>
              )}
              {canEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsAvatarPickerOpen(true)}
                    className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#111312] hover:bg-[#1F8476] text-white border-2 border-white shadow-sm flex items-center justify-center cursor-pointer transition-colors"
                    title="Change profile photo"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  {employee.avatar && (
                    <button
                      type="button"
                      onClick={async () => {
                        setIsUploadingAvatar(true);
                        try {
                          await apiRequest(`/employees/${employee.id}/avatar`, { method: "DELETE" });
                          updateEmployee(employee.id, { avatar: "" });
                          toastSuccess("Profile photo removed.");
                        } catch (err: any) {
                          toastError(err?.message || "Failed to remove photo.");
                        } finally {
                          setIsUploadingAvatar(false);
                        }
                      }}
                      className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-white hover:bg-rose-50 text-rose-600 border border-gray-200 shadow-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Remove profile photo"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </>
              )}
              {!canEdit && (
                <span
                  className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white ${
                    employee.status === "ACTIVE" ? "bg-[#62D84E]" : "bg-amber-400"
                  }`}
                />
              )}
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-[#1B2430] tracking-tight">
                  {employee.firstName} {employee.lastName}
                </h1>
                <Badge
                  variant="neutral"
                  size="sm"
                  className="font-mono bg-gray-100 text-[#4B5D6B]"
                >
                  {employee.employeeCode}
                </Badge>
                <Badge
                  variant={employee.status === "ACTIVE" ? "success" : "warning"}
                  size="sm"
                  dot
                >
                  {employee.status}
                </Badge>
              </div>

              <p className="text-sm font-semibold text-[#111312]">
                {desig?.title || "Senior Staff Member"}
              </p>

              <div className="flex items-center gap-4 text-xs text-[#697586] flex-wrap pt-1">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#111312]" />
                  {dept?.name || "Engineering"}
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#111312]" />
                  {branch?.city || "Pune HQ"} ({branch?.code || "PN-01"})
                </span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#111312]" />
                  Joined {formatDate(employee.joiningDate)}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              variant="outline"
              size="sm"
              className="h-9 text-xs px-3.5 border-[#DDE3EA] hover:border-[#111312] font-semibold text-[#1B2430]"
              leftIcon={isDark ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-[#111312]" />}
            >
              {isDark ? "Light Mode" : "Dark Mode"}
            </Button>
            {isAdmin && (
        <Modal
          isOpen={Boolean(pendingExitStatus)}
          onClose={() => setPendingExitStatus(null)}
          title={`Confirm Status Change — ${pendingExitStatus?.replace("_", " ")}`}
          description={
            pendingExitStatus === "EXITED"
              ? "Marks exit & F&F complete. Login stays deactivated and this employee is automatically hidden from Attendance, Leave, Performance, Payroll Runs, Departments, and the default Directory. Historical payslips and records are preserved."
              : "Provide separation / notice period details for audit compliance."
          }
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!pendingExitStatus || exitReason.trim().length < 5) return;
              const details = exitLastWorkingDay
                ? `${exitReason.trim()} (LWD: ${exitLastWorkingDay})`
                : exitReason.trim();
              await updateEmployeeStatus(employee.id, pendingExitStatus, details);
              setPendingExitStatus(null);
            }}
            className="space-y-4"
          >
            <Input
              label="Last Working Day (Optional)"
              type="date"
              value={exitLastWorkingDay}
              onChange={(e) => setExitLastWorkingDay(e.target.value)}
            />
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">
                Reason / Remarks (5–200 chars) *
              </label>
              <textarea
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value.slice(0, 200))}
                rows={3}
                placeholder="Enter resignation, notice period, or termination reason..."
                className="w-full p-2.5 text-xs bg-white border border-[#DDE3EA] rounded-xl text-[#111312] focus:outline-none focus:border-[#111312] resize-none"
                required
              />
              {exitReason.length > 0 && exitReason.trim().length < 5 && (
                <p className="text-[11px] text-[#C62828] mt-1">Minimum 5 characters required.</p>
              )}
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setPendingExitStatus(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={exitReason.trim().length < 5}
                className="bg-[#111312] hover:bg-[#16665b] text-white"
              >
                Confirm Status
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {canEdit && (
        <Modal
          isOpen={isAddEduOpen}
          onClose={() => setIsAddEduOpen(false)}
          title="Add Educational Qualification"
          description="Add degree, diploma, or certification details."
        >
          <form onSubmit={handleAddEducation} className="space-y-4">
            <Input
              label="Qualification / Degree"
              value={eduClass}
              onChange={(e) => setEduClass(e.target.value.slice(0, 60))}
              error={eduClass ? eduErrors.educationClass : undefined}
              placeholder="e.g. B.Tech Computer Science"
              required
            />
            <Input
              label="Institute / University"
              value={eduSchool}
              onChange={(e) => setEduSchool(e.target.value.slice(0, 100))}
              error={eduSchool ? eduErrors.schoolUniversity : undefined}
              placeholder="e.g. Pune University"
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Specialization / Board"
                value={eduField}
                onChange={(e) => setEduField(e.target.value.slice(0, 80))}
                error={eduField ? eduErrors.boardStudyField : undefined}
                placeholder="e.g. Computer Engineering"
                required
              />
              <Input
                label="Passing Year"
                value={eduYear}
                onChange={(e) => setEduYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
                error={eduYear ? eduErrors.year : undefined}
                placeholder="e.g. 2022"
                required
              />
            </div>
            <div className="pt-3 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setIsAddEduOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={Object.keys(eduErrors).length > 0}
                className="bg-[#111312] hover:bg-[#16665b] text-white"
              >
                Save Qualification
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {isSelf && (
              <Button
                type="button"
                onClick={() => {
                  setCurrentPassword("");
                  setNewPassword("");
                  setConfirmPassword("");
                  setShowCurrentPassword(false);
                  setShowNewPassword(false);
                  setShowConfirmPassword(false);
                  setIsPasswordModalOpen(true);
                }}
                variant="outline"
                size="sm"
                className="h-9 text-xs px-3.5 border-[#DDE3EA] hover:border-[#111312] font-semibold text-[#1B2430]"
                leftIcon={<KeyRound className="w-3.5 h-3.5 text-[#111312]" />}
              >
                Change Password
              </Button>
            )}
            {isAdmin && !isSelf && (
              <Button
                type="button"
                onClick={() => {
                  setNewPassword("");
                  setConfirmPassword("");
                  setShowNewPassword(false);
                  setShowConfirmPassword(false);
                  setIsAdminResetModalOpen(true);
                }}
                variant="outline"
                size="sm"
                className="h-9 text-xs px-3.5 border-[#DDE3EA] hover:border-[#111312] font-semibold text-[#1B2430]"
                leftIcon={<KeyRound className="w-3.5 h-3.5 text-[#111312]" />}
              >
                Reset Password
              </Button>
            )}
            {isAdmin && (employee.status === "RESIGNED" || employee.status === "TERMINATED") && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setPendingExitStatus("EXITED");
                  setExitReason("");
                  setExitLastWorkingDay("");
                }}
                className="h-9 text-xs px-3.5 border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold"
              >
                Mark as Exited
              </Button>
            )}
            {isAdmin && (
              <select
                aria-label="Employee Lifecycle Status"
                value={employee.status}
                onChange={(e) => {
                  const nextStatus = e.target.value as typeof employee.status;
                  if (
                    nextStatus === "NOTICE_PERIOD" ||
                    nextStatus === "RESIGNED" ||
                    nextStatus === "TERMINATED" ||
                    nextStatus === "EXITED"
                  ) {
                    setPendingExitStatus(nextStatus);
                    setExitReason("");
                    setExitLastWorkingDay("");
                    return;
                  }
                  void updateEmployeeStatus(employee.id, nextStatus, "Updated from HR Profile");
                }}
                className="h-9 text-xs px-2.5 rounded-lg border border-[#DDE3EA] bg-white font-semibold text-[#1B2430]"
              >
                <option value="ACTIVE">Status: Active</option>
                <option value="PROBATION">Status: Probation</option>
                <option value="NOTICE_PERIOD">Status: Notice Period</option>
                <option value="RESIGNED">Status: Resigned</option>
                <option value="TERMINATED">Status: Terminated</option>
                <option value="EXITED">Status: Exited (Hidden)</option>
              </select>
            )}
            {isAdmin && (
        <Modal
          isOpen={Boolean(pendingExitStatus)}
          onClose={() => setPendingExitStatus(null)}
          title={`Confirm Status Change — ${pendingExitStatus?.replace("_", " ")}`}
          description={
            pendingExitStatus === "EXITED"
              ? "Marks exit & F&F complete. Login stays deactivated and this employee is automatically hidden from Attendance, Leave, Performance, Payroll Runs, Departments, and the default Directory. Historical payslips and records are preserved."
              : "Provide separation / notice period details for audit compliance."
          }
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!pendingExitStatus || exitReason.trim().length < 5) return;
              const details = exitLastWorkingDay
                ? `${exitReason.trim()} (LWD: ${exitLastWorkingDay})`
                : exitReason.trim();
              await updateEmployeeStatus(employee.id, pendingExitStatus, details);
              setPendingExitStatus(null);
            }}
            className="space-y-4"
          >
            <Input
              label="Last Working Day (Optional)"
              type="date"
              value={exitLastWorkingDay}
              onChange={(e) => setExitLastWorkingDay(e.target.value)}
            />
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">
                Reason / Remarks (5–200 chars) *
              </label>
              <textarea
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value.slice(0, 200))}
                rows={3}
                placeholder="Enter resignation, notice period, or termination reason..."
                className="w-full p-2.5 text-xs bg-white border border-[#DDE3EA] rounded-xl text-[#111312] focus:outline-none focus:border-[#111312] resize-none"
                required
              />
              {exitReason.length > 0 && exitReason.trim().length < 5 && (
                <p className="text-[11px] text-[#C62828] mt-1">Minimum 5 characters required.</p>
              )}
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setPendingExitStatus(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={exitReason.trim().length < 5}
                className="bg-[#111312] hover:bg-[#16665b] text-white"
              >
                Confirm Status
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {canEdit && (
              <Button
                onClick={() => {
                  setEditSalutation(employee.salutation || "");
                  setEditFirstName(employee.firstName);
                  setEditLastName(employee.lastName);
                  setEditGender(employee.gender || "");
                  setEditPhone(employee.phone);
                  setEditEmail(employee.email);
                  setEditPersonalEmail(employee.personalEmail || "");
                  setEditDob(employee.dob || "");
                  setEditBloodGroup(employee.bloodGroup || "");
                  setEditMaritalStatus(employee.maritalStatus || "");
                  setEditCurrentAddress(employee.presentAddress || "");
                  setEditPermanentAddress(employee.permanentAddress || "");
                  setEditEmergencyName(employee.emergencyContactName || "");
                  setEditEmergencyPhone(employee.emergencyContactPhone || "");
                  setEditPan(employee.pan || "");
                  setEditAadhaar(employee.aadhaar || "");
                  setEditUan(employee.uan || "");
                  setEditBankName(employee.bankName || "");
                  setEditBankAccount(employee.accountNumber || "");
                  setEditIfsc(employee.ifscCode || "");
                  const existingMonthly = salary?.monthlyCtc || employee.monthlyCtc || 0;
                  const existingAnnual =
                    salary?.annualCtc ||
                    employee.annualCtc ||
                    (existingMonthly ? existingMonthly * 12 : 0);
                  setEditCtc(existingMonthly);
                  setEditAnnualCtc(existingAnnual);
                  setEditPliAmount(employee.performanceBonusAmount || 0);
                  setEditPliFrequency(
                    (employee.performanceBonusFrequency as BonusFrequency) || "YEARLY"
                  );
                  setEditJoiningBonusAmount(employee.joiningBonusAmount || 0);
                  setEditJoiningBonusFrequency(
                    (employee.joiningBonusFrequency as BonusFrequency) || "YEARLY"
                  );
                  setEditAutoPresent(Boolean(employee.autoPresent));
                  const existingGross =
                    salary && (salary.basic > 0 || salary.hra > 0 || salary.specialAllowance > 0)
                      ? salary.basic + salary.hra + salary.specialAllowance
                      : null;
                  setEditMonthlyGross(existingGross);
                  setEditDeptId(employee.departmentId);
                  setEditDesigId(employee.designationId);
                  setEditBranchId(employee.branchId);
                  setEditManagerId(employee.managerId || "");
                  setEditSecondaryManagerId(employee.secondaryManagerId || "");
                  setIsEditOpen(true);
                }}
                variant="outline"
                size="sm"
                className="h-9 text-xs px-3.5 border-[#DDE3EA] hover:border-[#111312] font-semibold text-[#1B2430]"
                leftIcon={<Edit className="w-3.5 h-3.5 text-[#111312]" />}
              >
                {isAdmin ? "Edit HR Record" : "Edit My Contact"}
              </Button>
            )}

            {canViewFinancials && (
              <Button
                onClick={() => navigate(`/payroll/payslips?emp=${employee.id}`)}
                variant="primary"
                size="sm"
                className="h-9 text-xs px-3.5 bg-[#111312] hover:bg-[#16665b] text-white font-bold"
                leftIcon={<Receipt className="w-3.5 h-3.5" />}
              >
                {isSelf ? "My Payslips" : "View Payslips"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Profile Tabs */}
      <Tabs defaultValue={initialTab} value={profileTab} onValueChange={setProfileTab}>
        <TabList className="bg-white px-4 rounded-t-xl border border-b-0 border-[#DDE3EA]">
          <TabTrigger value="overview">Overview</TabTrigger>
          <TabTrigger value="employment">Employment</TabTrigger>

          {canViewPersonalDossier && <TabTrigger value="personal">Personal</TabTrigger>}

          {canViewAttendanceLeaves && (
            <TabTrigger value="attendance" badge={empAttendance.length}>
              Attendance
            </TabTrigger>
          )}

          {canViewAttendanceLeaves && (
            <TabTrigger value="leave" badge={empLeaves.length}>
              Leave
            </TabTrigger>
          )}

          {canViewFinancials && <TabTrigger value="payroll">Payroll</TabTrigger>}

          {canViewDocuments && (
            <TabTrigger value="documents" badge={empDocs.length}>
              Documents
            </TabTrigger>
          )}

          {canViewActivity && <TabTrigger value="activity">Activity</TabTrigger>}
        </TabList>

        <div className="bg-white rounded-b-xl border border-[#DDE3EA] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
          {/* TAB 1: OVERVIEW */}
          <TabContent value="overview">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Column 1: Contact card */}
              <div className="space-y-6">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-3">
                    Contact & Communication
                  </h4>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <span className="text-[#697586]">Corporate Email:</span>
                      <p className="font-semibold text-[#1B2430] mt-0.5">{employee.email}</p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Mobile Number:</span>
                      <p className="font-semibold text-[#1B2430] mt-0.5">
                        {canViewPersonalDossier ? employee.phone : `+91 ••••• ••${employee.phone.slice(-3)}`}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Reporting Manager:</span>
                      <p className="font-semibold text-[#1B2430] mt-0.5">
                        {manager ? `${manager.firstName} ${manager.lastName}` : "Executive Board"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Senior Reporting Manager:</span>
                      <p className="font-semibold text-[#1B2430] mt-0.5">
                        {seniorManager ? getLeaderDisplayLabel(seniorManager) : "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Assigned Shift:</span>
                      <p className="font-semibold text-[#1B2430] mt-0.5">
                        {shift?.name} ({shift?.startTime} - {shift?.endTime})
                      </p>
                    </div>
                  </div>
                </div>

                {/* Statutory IDs (Protected) */}
                <div className="pt-4 border-t border-[#DDE3EA]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-3 flex items-center justify-between">
                    <span>Statutory Identification</span>
                    {!canViewStatutoryIds && (
                      <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200 flex items-center gap-1 font-semibold">
                        <Lock className="w-2.5 h-2.5" /> Confidential
                      </span>
                    )}
                  </h4>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#697586]">Income Tax PAN:</span>
                      <span className="font-mono font-semibold text-[#1B2430]">
                        {canViewStatutoryIds ? employee.pan : "••••••412E"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#697586]">Aadhaar Card:</span>
                      <span className="font-mono font-semibold text-[#1B2430]">
                        {canViewStatutoryIds ? employee.aadhaar : maskString(employee.aadhaar, 4)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#697586]">EPFO UAN:</span>
                      <span className="font-mono font-semibold text-[#1B2430]">
                        {canViewStatutoryIds ? employee.uan : "••••••••8912"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Column 2: Attendance & Leave Overview (or Role Overview for Colleague) */}
              <div className="space-y-6">
                {canViewAttendanceLeaves ? (
                  <>
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-3">
                        Attendance This Month
                      </h4>
                      <div className="p-4 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] space-y-2.5 text-xs">
                        {(() => {
                          const currentMonth = new Date().toISOString().slice(0, 7);
                          const monthAttendance = empAttendance.filter((a) =>
                            a.date.startsWith(currentMonth)
                          );
                          const presentCount = monthAttendance.filter(
                            (a) => a.status === "PRESENT" || a.status === "LATE"
                          ).length;
                          const lateCount = monthAttendance.filter(
                            (a) => a.status === "LATE"
                          ).length;
                          const leaveCount = empLeaves.filter(
                            (l) => l.status === "APPROVED" && l.fromDate.startsWith(currentMonth)
                          ).reduce((sum, l) => sum + (l.days || 1), 0);

                          return (
                            <>
                              <div className="flex justify-between items-center">
                                <span className="text-[#697586]">Present Days:</span>
                                <span className="font-bold text-emerald-600">
                                  {presentCount} Days
                                </span>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-[#697586]">Late Arrivals:</span>
                                <span className="font-bold text-amber-600">
                                  {lateCount}
                                </span>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-[#697586]">Approved Leaves:</span>
                                <span className="font-bold text-[#111312]">
                                  {leaveCount} Days
                                </span>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-3">
                        Leave Balances
                      </h4>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {(() => {
                          let storedBalances: any[] = Array.isArray(leaveBalances) && leaveBalances.length > 0 ? leaveBalances : [];
                          if (storedBalances.length === 0) {
                            try {
                              storedBalances = JSON.parse(
                                localStorage.getItem("ga_hrms_leave_balances") || "[]"
                              );
                            } catch {
                              storedBalances = [];
                            }
                          }

                          return leaveTypes
                            .filter((lt) => lt.code !== "LWP" && lt.code !== "LOP")
                            .map((lt) => {
                              const bal = storedBalances.find(
                                (b) =>
                                  (b.employeeId === employee.id ||
                                    b.employeeId === employee.employeeCode) &&
                                  b.leaveTypeId === lt.id
                              );
                              const allocated = bal ? bal.allocated : 0;
                              const remaining = bal ? bal.available : 0;
                              return (
                                <div
                                  key={lt.id}
                                  className="p-3 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA]"
                                >
                                  <span className="text-[11px] text-[#4B5D6B] font-semibold truncate block">
                                    {lt.name}
                                  </span>
                                  <p className="text-lg font-bold text-[#111312] mt-1">
                                    {remaining} / {allocated}
                                  </p>
                                </div>
                              );
                            });
                        })()}
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-3">
                      Professional Competencies
                    </h4>
                    <div className="p-4 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] space-y-3 text-xs">
                      <p className="text-[#4B5D6B] leading-relaxed">
                        Member of the {dept?.name || "Engineering"} organization at {branch?.name || "Pune HQ"}.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#DDE3EA] text-[11px] font-medium text-[#1B2430]">
                          React / TypeScript
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#DDE3EA] text-[11px] font-medium text-[#1B2430]">
                          Cloud Architecture
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#DDE3EA] text-[11px] font-medium text-[#1B2430]">
                          System Reliability
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Column 3: Payroll Summary (Protected) or Role Highlights */}
              <div className="space-y-6">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-3 flex items-center justify-between">
                    <span>Salary & Compensation</span>
                    {!canViewFinancials && (
                      <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200 flex items-center gap-1 font-semibold">
                        <Lock className="w-2.5 h-2.5" /> Confidential
                      </span>
                    )}
                  </h4>

                  {canViewFinancials ? (
                    <div className="p-4 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] space-y-3">
                      <div>
                        <span className="text-[11px] text-[#697586] font-medium">Monthly CTC</span>
                        <p className="text-xl font-bold text-[#1B2430]">
                          {formatINR(salary?.monthlyCtc || employee.monthlyCtc)}
                        </p>
                      </div>
                      <div className="flex justify-between text-xs pt-2 border-t border-[#DDE3EA]">
                        <span className="text-[#697586]">Annual CTC (Fixed):</span>
                        <span className="font-semibold text-[#1B2430]">
                          {formatINR(salary?.annualCtc || employee.annualCtc)}
                        </span>
                      </div>
                      {(employee.joiningBonusAmount ?? 0) > 0 && (
                        <div className="flex justify-between text-xs">
                          <span className="text-[#697586]">
                            Joining Bonus ({employee.joiningBonusFrequency || "YEARLY"}):
                          </span>
                          <span className="font-semibold text-[#1B2430]">
                            {formatINR(employee.joiningBonusAmount || 0)}
                          </span>
                        </div>
                      )}
                      {(employee.performanceBonusAmount ?? 0) > 0 && (
                        <div className="flex justify-between text-xs">
                          <span className="text-[#697586]">
                            PLI ({employee.performanceBonusFrequency || "YEARLY"}):
                          </span>
                          <span className="font-semibold text-[#1B2430]">
                            {formatINR(employee.performanceBonusAmount || 0)}
                          </span>
                        </div>
                      )}
                      {((employee.joiningBonusAmount ?? 0) > 0 ||
                        (employee.performanceBonusAmount ?? 0) > 0) && (
                        <div className="flex justify-between text-xs pt-1.5 border-t border-dashed border-[#DDE3EA]">
                          <span className="text-[#697586] font-medium">Total CTC (incl. variable):</span>
                          <span className="font-bold text-[#1B2430]">
                            {formatINR(
                              (salary?.annualCtc || employee.annualCtc || 0) +
                                (employee.joiningBonusAmount
                                  ? employee.joiningBonusAmount *
                                    (employee.joiningBonusFrequency === "MONTHLY"
                                      ? 12
                                      : employee.joiningBonusFrequency === "QUARTERLY"
                                        ? 4
                                        : employee.joiningBonusFrequency === "HALF_YEARLY"
                                          ? 2
                                          : 1)
                                  : 0) +
                                (employee.performanceBonusAmount
                                  ? employee.performanceBonusAmount *
                                    (employee.performanceBonusFrequency === "MONTHLY"
                                      ? 12
                                      : employee.performanceBonusFrequency === "QUARTERLY"
                                        ? 4
                                        : employee.performanceBonusFrequency === "HALF_YEARLY"
                                          ? 2
                                          : 1)
                                  : 0)
                            )}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-xs">
                        <span className="text-[#697586]">Disbursement Bank:</span>
                        <span className="font-semibold text-[#1B2430]">{employee.bankName}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-[#697586]">Account Number:</span>
                        <span className="font-mono text-[#1B2430]">{employee.accountNumber}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] text-center space-y-2">
                      <Lock className="w-8 h-8 text-[#697586]/40 mx-auto" />
                      <p className="text-xs font-bold text-[#1B2430]">Financial Record Confidential</p>
                      <p className="text-[11px] text-[#697586]">
                        Compensation details are strictly restricted to the employee and authorized HR officers.
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-2">
                    Key Milestones
                  </h4>
                  <div className="space-y-2 text-xs">
                    <div className="p-2.5 bg-[#F7F9FB] rounded-lg border border-[#DDE3EA] flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-semibold text-[#1B2430]">Onboarding Dossier Verified</p>
                        <p className="text-[11px] text-[#697586]">Compliance check completed</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </TabContent>

          {/* TAB 2: EMPLOYMENT */}
          <TabContent value="employment">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 text-xs">
              <div>
                <span className="text-[#697586]">Employee Code</span>
                <p className="text-sm font-semibold text-[#1B2430] mt-1 font-mono">{employee.employeeCode}</p>
              </div>
              <div>
                <span className="text-[#697586]">Joining Date</span>
                <p className="text-sm font-semibold text-[#1B2430] mt-1">{formatDate(employee.joiningDate)}</p>
              </div>
              <div>
                <span className="text-[#697586]">Department</span>
                <p className="text-sm font-semibold text-[#1B2430] mt-1">{dept?.name}</p>
              </div>
              <div>
                <span className="text-[#697586]">Designation</span>
                <p className="text-sm font-semibold text-[#1B2430] mt-1">{desig?.title}</p>
              </div>
              <div>
                <span className="text-[#697586]">Employment Type</span>
                <p className="text-sm font-semibold text-[#1B2430] mt-1">{employee.employmentType}</p>
              </div>
              <div>
                <span className="text-[#697586]">Branch Office</span>
                <p className="text-sm font-semibold text-[#1B2430] mt-1">{branch?.name}</p>
              </div>
            </div>
          </TabContent>

          {/* TAB 3: PERSONAL (Protected) */}
          {canViewPersonalDossier && (
            <TabContent value="personal">
              <div className="space-y-6">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-3">
                    Basic Personal Dossier
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                    <div>
                      <span className="text-[#697586]">Full Name</span>
                      <p className="text-sm font-semibold text-[#1B2430] mt-1">
                        {employee.firstName} {employee.middleName ? `${employee.middleName} ` : ""}{employee.lastName}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Gender</span>
                      <p className="text-sm font-semibold text-[#1B2430] mt-1">{employee.gender}</p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Date of Birth</span>
                      <p className="text-sm font-semibold text-[#1B2430] mt-1">{formatDate(employee.dob)}</p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Blood Group</span>
                      <p className="text-sm font-semibold text-[#1B2430] mt-1">{employee.bloodGroup || "O+"}</p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Personal Email</span>
                      <p className="text-sm font-semibold text-[#1B2430] mt-1">{employee.personalEmail || employee.email}</p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Contact Phone</span>
                      <p className="text-sm font-semibold text-[#1B2430] mt-1">{employee.phone}</p>
                    </div>
                    <div>
                      <span className="text-[#697586]">Emergency Contact</span>
                      <p className="text-sm font-semibold text-[#1B2430] mt-1">
                        {employee.emergencyContactName ? `${employee.emergencyContactName} (${employee.emergencyContactRelation || "Family"})` : employee.phone}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Residential Addresses */}
                <div className="pt-4 border-t border-[#DDE3EA]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586] mb-3">
                    Residential Addresses
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA]">
                      <span className="font-bold text-[#1B2430] block mb-1">Present Residential Address</span>
                      <p className="text-[#4B5D6B]">{employee.presentAddress || "Not provided"}</p>
                      {(employee.presentCity || employee.presentState || employee.presentPincode) && (
                        <p className="text-[#697586] text-[11px] mt-0.5">
                          {[employee.presentCity, employee.presentState].filter(Boolean).join(", ")}
                          {employee.presentPincode ? ` - ${employee.presentPincode}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="p-3.5 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA]">
                      <span className="font-bold text-[#1B2430] block mb-1">Permanent Hometown Address</span>
                      <p className="text-[#4B5D6B]">{employee.permanentAddress || employee.presentAddress || "Not provided"}</p>
                      {(employee.permanentCity || employee.presentCity || employee.permanentState || employee.presentState || employee.permanentPincode || employee.presentPincode) && (
                        <p className="text-[#697586] text-[11px] mt-0.5">
                          {[
                            employee.permanentCity || employee.presentCity,
                            employee.permanentState || employee.presentState,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                          {(employee.permanentPincode || employee.presentPincode)
                            ? ` - ${employee.permanentPincode || employee.presentPincode}`
                            : ""}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Educational Qualifications */}
                {((employee.educationDetails && employee.educationDetails.length > 0) || canEdit) && (
                  <div className="pt-4 border-t border-[#DDE3EA]">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#697586]">
                        Educational Qualifications
                      </h4>
                      {isAdmin && (
        <Modal
          isOpen={Boolean(pendingExitStatus)}
          onClose={() => setPendingExitStatus(null)}
          title={`Confirm Status Change — ${pendingExitStatus?.replace("_", " ")}`}
          description={
            pendingExitStatus === "EXITED"
              ? "Marks exit & F&F complete. Login stays deactivated and this employee is automatically hidden from Attendance, Leave, Performance, Payroll Runs, Departments, and the default Directory. Historical payslips and records are preserved."
              : "Provide separation / notice period details for audit compliance."
          }
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!pendingExitStatus || exitReason.trim().length < 5) return;
              const details = exitLastWorkingDay
                ? `${exitReason.trim()} (LWD: ${exitLastWorkingDay})`
                : exitReason.trim();
              await updateEmployeeStatus(employee.id, pendingExitStatus, details);
              setPendingExitStatus(null);
            }}
            className="space-y-4"
          >
            <Input
              label="Last Working Day (Optional)"
              type="date"
              value={exitLastWorkingDay}
              onChange={(e) => setExitLastWorkingDay(e.target.value)}
            />
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">
                Reason / Remarks (5–200 chars) *
              </label>
              <textarea
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value.slice(0, 200))}
                rows={3}
                placeholder="Enter resignation, notice period, or termination reason..."
                className="w-full p-2.5 text-xs bg-white border border-[#DDE3EA] rounded-xl text-[#111312] focus:outline-none focus:border-[#111312] resize-none"
                required
              />
              {exitReason.length > 0 && exitReason.trim().length < 5 && (
                <p className="text-[11px] text-[#C62828] mt-1">Minimum 5 characters required.</p>
              )}
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setPendingExitStatus(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={exitReason.trim().length < 5}
                className="bg-[#111312] hover:bg-[#16665b] text-white"
              >
                Confirm Status
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {canEdit && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setIsAddEduOpen(true)}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          + Add Education
                        </Button>
                      )}
                    </div>
                    {employee.educationDetails && employee.educationDetails.length > 0 ? (
                      <div className="border border-[#DDE3EA] rounded-xl overflow-hidden">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[#697586] font-semibold">
                            <tr>
                              <th className="py-2.5 px-3">Qualification</th>
                              <th className="py-2.5 px-3">Institute / University</th>
                              <th className="py-2.5 px-3">Specialization</th>
                              <th className="py-2.5 px-3">Year</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#DDE3EA]">
                            {employee.educationDetails.map((edu, idx) => (
                              <tr key={edu.id || `edu-${idx}`} className="hover:bg-[#F7F9FB]/60">
                                <td className="py-2 px-3 font-semibold text-[#1B2430]">{edu.educationClass}</td>
                                <td className="py-2 px-3 text-[#4B5D6B]">{edu.schoolUniversity}</td>
                                <td className="py-2 px-3 text-[#697586]">{edu.boardStudyField}</td>
                                <td className="py-2 px-3 text-[#697586]">{edu.year}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-[#697586]">No educational qualifications added yet.</p>
                    )}
                  </div>
                )}
              </div>
            </TabContent>
          )}

          {/* TAB 4: ATTENDANCE */}
          {canViewAttendanceLeaves && (
            <TabContent value="attendance">
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-[#1B2430]">Attendance Logs</h4>
                <div className="overflow-x-auto border border-[#DDE3EA] rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] font-semibold text-[#697586]">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">First In</th>
                        <th className="py-2.5 px-3">Last Out</th>
                        <th className="py-2.5 px-3">Hours Logged</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDE3EA]">
                      {empAttendance.map((a) => (
                        <tr key={a.id} className="hover:bg-[#F7F9FB]/60">
                          <td className="py-2.5 px-3 font-medium text-[#1B2430]">{formatDate(a.date)}</td>
                          <td className="py-2.5 px-3">{formatTime(a.firstIn)}</td>
                          <td className="py-2.5 px-3">{formatTime(a.lastOut)}</td>
                          <td className="py-2.5 px-3 font-semibold text-[#1B2430]">{a.workingHours} hrs</td>
                          <td className="py-2.5 px-3">
                            <Badge
                              variant={a.status === "PRESENT" ? "success" : a.status === "LATE" ? "warning" : "neutral"}
                              size="sm"
                            >
                              {a.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabContent>
          )}

          {/* TAB 5: LEAVE */}
          {canViewAttendanceLeaves && (
            <TabContent value="leave">
              <div className="space-y-5">
                <div>
                  <h4 className="text-sm font-bold text-[#1B2430] mb-3">Leave Balances</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {(() => {
                      let storedBalances: any[] = Array.isArray(leaveBalances) && leaveBalances.length > 0 ? leaveBalances : [];
                      if (storedBalances.length === 0) {
                        try {
                          storedBalances = JSON.parse(
                            localStorage.getItem("ga_hrms_leave_balances") || "[]"
                          );
                        } catch {
                          storedBalances = [];
                        }
                      }

                      return leaveTypes
                        .filter((lt) => lt.code !== "LWP" && lt.code !== "LOP")
                        .map((lt) => {
                          const bal = storedBalances.find(
                            (b) =>
                              (b.employeeId === employee.id ||
                                b.employeeId === employee.employeeCode) &&
                              b.leaveTypeId === lt.id
                          );
                          const allocated = bal ? bal.allocated : 0;
                          const used = bal ? bal.used : 0;
                          const available = bal ? bal.available : 0;
                          return (
                            <div
                              key={lt.id}
                              className="p-3.5 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA]"
                            >
                              <span className="text-[11px] text-[#4B5D6B] font-semibold block truncate">
                                {lt.name}
                              </span>
                              <p className="text-xl font-bold text-[#111312] mt-1">
                                {available} <span className="text-xs font-medium text-[#697586]">/ {allocated}</span>
                              </p>
                              <p className="text-[11px] text-[#697586] mt-0.5">{used} used</p>
                            </div>
                          );
                        });
                    })()}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-[#1B2430] mb-3">Leave Applications</h4>
                {empLeaves.length === 0 ? (
                  <p className="text-xs text-[#697586]">No leave requests recorded for this employee.</p>
                ) : (
                  <div className="divide-y divide-[#DDE3EA] border border-[#DDE3EA] rounded-xl p-3 bg-[#F7F9FB]/40">
                    {empLeaves.map((l) => {
                      const lt = leaveTypes.find((t) => t.id === l.leaveTypeId);
                      return (
                        <div key={l.id} className="py-3 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold text-[#1B2430]">
                              {lt?.name} ({l.days} Days)
                            </p>
                            <p className="text-[#697586] mt-0.5">
                              {formatDate(l.fromDate)} to {formatDate(l.toDate)} • {l.reason}
                            </p>
                          </div>
                          <Badge variant={l.status === "APPROVED" ? "success" : "warning"} size="sm">
                            {l.status}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                )}
                </div>
              </div>
            </TabContent>
          )}

          {/* TAB 6: PAYROLL (visible to Admin/HR and the employee themselves; Payslips stay Admin-only for now) */}
          {canViewFinancials && (
            <TabContent value="payroll">
              {(() => {
                const monthlyCtc = salary?.monthlyCtc ?? employee.monthlyCtc ?? 0;
                const fallback = calculateSalaryComponents(monthlyCtc);
                const hasComponents = Boolean(
                  salary && (salary.basic > 0 || salary.hra > 0 || salary.specialAllowance > 0)
                );
                const basic = hasComponents ? salary!.basic : fallback.basic;
                const hra = hasComponents ? salary!.hra : fallback.hra;
                const special = hasComponents ? salary!.specialAllowance : fallback.specialAllowance;
                const gross = basic + hra + special;
                const pfEmployer = (salary as any)?.pfEmployer ?? fallback.totalEmployerPf;
                const esicEmployer = (salary as any)?.esicEmployer ?? fallback.esicEmployer;
                const pfEmployee = salary?.pfEmployee ?? fallback.pfEmployee;
                const pt = salary?.professionalTax ?? fallback.professionalTax;
                const esicEmployee = salary?.esicEmployee ?? fallback.esicEmployee;
                const tds = salary?.tdsMonthly ?? 0;
                const otherDed = salary?.otherDeductions ?? 0;
                const totalEmpDeductions = pfEmployee + pt + esicEmployee + tds + otherDed;
                const inHand = Math.max(0, gross - totalEmpDeductions);

                return (
                  <div className="space-y-6">
                    <div className="p-4 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="text-xs text-[#697586] font-medium">
                          Monthly Compensation Structure (CTC)
                        </span>
                        <p className="text-2xl font-bold text-[#1B2430] mt-0.5">
                          {formatINR(monthlyCtc)} / month
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <span className="text-[11px] text-[#697586] font-medium block">
                            Est. Monthly In-Hand
                          </span>
                          <span className="text-lg font-bold text-emerald-700">
                            {formatINR(inHand)}
                          </span>
                        </div>
                        {isAdmin && (
                          <Button
                            onClick={() => navigate(`/payroll/payslips?emp=${employee.id}`)}
                            variant="primary"
                            size="sm"
                            className="bg-[#111312] hover:bg-[#16665b] text-white font-bold"
                          >
                            View All Payslips
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                      {/* Earnings */}
                      <div className="p-4 border border-[#DDE3EA] rounded-xl space-y-2.5 bg-white">
                        <h5 className="font-bold text-emerald-700 uppercase tracking-wider text-[11px]">
                          Earnings Breakdown (Gross)
                        </h5>
                        <div className="flex justify-between">
                          <span className="text-[#697586]">Basic Salary (50%):</span>
                          <span className="font-semibold text-[#1B2430]">{formatINR(basic)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#697586]">House Rent Allowance (HRA, 30%):</span>
                          <span className="font-semibold text-[#1B2430]">{formatINR(hra)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#697586]">Special Allowance (20%):</span>
                          <span className="font-semibold text-[#1B2430]">{formatINR(special)}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-[#DDE3EA] font-semibold">
                          <span className="text-[#1B2430]">Monthly Gross:</span>
                          <span className="text-[#1B2430]">{formatINR(gross)}</span>
                        </div>
                        {(pfEmployer > 0 || esicEmployer > 0) && (
                          <div className="pt-2 border-t border-dashed border-[#DDE3EA] space-y-1.5 text-[11px]">
                            <div className="flex justify-between text-[#697586]">
                              <span>Employer PF (13%):</span>
                              <span>+{formatINR(pfEmployer)}</span>
                            </div>
                            {esicEmployer > 0 && (
                              <div className="flex justify-between text-[#697586]">
                                <span>Employer ESIC (3.25%):</span>
                                <span>+{formatINR(esicEmployer)}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Deductions */}
                      <div className="p-4 border border-[#DDE3EA] rounded-xl space-y-2.5 bg-white">
                        <h5 className="font-bold text-rose-700 uppercase tracking-wider text-[11px]">
                          Statutory Deductions
                        </h5>
                        <div className="flex justify-between">
                          <span className="text-[#697586]">Employee PF (12%):</span>
                          <span className="font-semibold text-rose-600">{formatINR(pfEmployee)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#697586]">Professional Tax (PT):</span>
                          <span className="font-semibold text-rose-600">{formatINR(pt)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#697586]">Employee ESIC (0.75%):</span>
                          <span className="font-semibold text-rose-600">{formatINR(esicEmployee)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#697586]">Monthly TDS:</span>
                          <span className="font-semibold text-rose-600">{formatINR(tds)}</span>
                        </div>
                        {otherDed > 0 && (
                          <div className="flex justify-between">
                            <span className="text-[#697586]">Other Deductions:</span>
                            <span className="font-semibold text-rose-600">{formatINR(otherDed)}</span>
                          </div>
                        )}
                        <div className="flex justify-between pt-2 border-t border-[#DDE3EA] font-semibold">
                          <span className="text-[#1B2430]">Total Employee Deductions:</span>
                          <span className="text-rose-700">-{formatINR(totalEmpDeductions)}</span>
                        </div>
                      </div>
                    </div>
                    {((employee.joiningBonusAmount ?? 0) > 0 ||
                      (employee.performanceBonusAmount ?? 0) > 0) && (
                      <div className="p-4 border border-[#DDE3EA] rounded-xl bg-white text-xs space-y-2">
                        <h5 className="font-bold text-[#1B2430] uppercase tracking-wider text-[11px]">
                          Variable Compensation
                        </h5>
                        {(employee.joiningBonusAmount ?? 0) > 0 && (
                          <div className="flex justify-between">
                            <span className="text-[#697586]">
                              Joining Bonus ({employee.joiningBonusFrequency || "YEARLY"}):
                            </span>
                            <span className="font-semibold text-[#1B2430]">
                              {formatINR(employee.joiningBonusAmount || 0)}
                            </span>
                          </div>
                        )}
                        {(employee.performanceBonusAmount ?? 0) > 0 && (
                          <div className="flex justify-between">
                            <span className="text-[#697586]">
                              PLI ({employee.performanceBonusFrequency || "YEARLY"}):
                            </span>
                            <span className="font-semibold text-[#1B2430]">
                              {formatINR(employee.performanceBonusAmount || 0)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </TabContent>
          )}

          {/* TAB 7: DOCUMENTS */}
          {canViewDocuments && (
            <TabContent value="documents">
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#1B2430]">Employee Document Vault</h4>
                    <p className="text-[11px] text-[#697586]">
                      {mandatoryUploadedCount} / {MANDATORY_CHECKLIST.length} mandatory corporate
                      documents uploaded &bull; Synced with Document Vault
                    </p>
                  </div>
                  {canUploadDocForTarget && (
                    <Button
                      onClick={() => setIsUploadDocModalOpen(true)}
                      variant="outline"
                      size="sm"
                      className="border-[#DDE3EA] hover:border-[#111312] text-xs font-semibold shrink-0"
                      leftIcon={<Upload className="w-3.5 h-3.5 text-[#111312]" />}
                    >
                      Upload Document
                    </Button>
                  )}
                </div>

                {empDocs.length === 0 ? (
                  <div className="p-8 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] text-center text-xs text-[#697586]">
                    No documents uploaded for {employee.firstName} yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {empDocs.map((doc) => {
                      const real = hasRealFile(doc);
                      const catMeta = getCategoryMeta(doc.category);
                      const subtype = getSubtypeLabel(doc.category, doc.documentType);
                      const expiryState = getExpiryState(doc.expiryDate);
                      const canDel = isAdmin || (isSelf && doc.status !== "VERIFIED");

                      return (
                        <div
                          key={doc.id}
                          className="p-3.5 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] flex items-start justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <FileText className="w-5 h-5 text-[#111312] shrink-0 mt-0.5" />
                            <div className="min-w-0 space-y-1">
                              <p className="text-xs font-semibold text-[#1B2430] truncate">
                                {doc.title}
                              </p>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${catMeta.badgeClass}`}
                                >
                                  {catMeta.shortLabel}
                                </span>
                                {subtype && subtype !== doc.title && (
                                  <span className="text-[10px] text-[#4B5D6B] truncate">
                                    {subtype}
                                  </span>
                                )}
                                {!real ? (
                                  <Badge variant="warning" size="sm">
                                    No File Attached
                                  </Badge>
                                ) : doc.status === "VERIFIED" ? (
                                  <Badge variant="success" size="sm">
                                    Verified
                                  </Badge>
                                ) : doc.status === "REJECTED" ? (
                                  <Badge variant="danger" size="sm">
                                    Rejected
                                  </Badge>
                                ) : (
                                  <Badge variant="warning" size="sm">
                                    Pending
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[10px] text-[#697586]">
                                {shortFileFormat(doc.fileType || doc.originalFileName)} &bull;{" "}
                                {doc.fileSize} &bull; {formatDate(doc.uploadDate)}
                                {doc.expiryDate && (
                                  <span
                                    className={
                                      expiryState === "EXPIRED"
                                        ? " text-[#C62828] font-semibold"
                                        : expiryState === "EXPIRING_SOON"
                                        ? " text-amber-700 font-semibold"
                                        : ""
                                    }
                                  >
                                    {" "}
                                    &bull; Exp {formatDate(doc.expiryDate)}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="sm"
                              title={real ? "Preview document" : "View details"}
                              className="h-8 w-8 p-0 text-[#111312] hover:bg-[#111312]/10"
                              onClick={() => setPreviewDoc(doc)}
                            >
                              <Eye className="w-4 h-4" />
                            </Button>
                            {real && (
                              <a
                                href={getDownloadUrl(doc.r2Key!)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Download document"
                                className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[#111312] hover:bg-[#111312]/10"
                              >
                                <Download className="w-4 h-4" />
                              </a>
                            )}
                            {canDel && (
                              <button
                                type="button"
                                title="Delete document"
                                onClick={() => setDeletingDoc(doc)}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[#697586] hover:text-[#C62828] hover:bg-rose-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </TabContent>
          )}

          {/* TAB 8: ACTIVITY */}
          {canViewActivity && (
            <TabContent value="activity">
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#1B2430]">
                  Audit Trail for {employee.firstName}
                </h4>
                {isEmpLogsLoading ? (
                  <p className="text-xs text-[#697586]">Loading audit logs...</p>
                ) : empLogs.length === 0 ? (
                  <p className="text-xs text-[#697586]">No specific audit logs recorded.</p>
                ) : (
                  empLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 bg-[#F7F9FB] rounded-lg border border-[#DDE3EA] text-xs flex justify-between"
                    >
                      <div>
                        <span className="font-semibold text-[#1B2430]">{log.action}</span>
                        <p className="text-[#4B5D6B] mt-0.5">{log.details}</p>
                      </div>
                      <span className="text-[11px] text-[#697586] shrink-0">
                        {new Date(log.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </TabContent>
          )}
        </div>
      </Tabs>

      {/* Edit Profile Modal */}
      {isAdmin && (
        <Modal
          isOpen={Boolean(pendingExitStatus)}
          onClose={() => setPendingExitStatus(null)}
          title={`Confirm Status Change — ${pendingExitStatus?.replace("_", " ")}`}
          description={
            pendingExitStatus === "EXITED"
              ? "Marks exit & F&F complete. Login stays deactivated and this employee is automatically hidden from Attendance, Leave, Performance, Payroll Runs, Departments, and the default Directory. Historical payslips and records are preserved."
              : "Provide separation / notice period details for audit compliance."
          }
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!pendingExitStatus || exitReason.trim().length < 5) return;
              const details = exitLastWorkingDay
                ? `${exitReason.trim()} (LWD: ${exitLastWorkingDay})`
                : exitReason.trim();
              await updateEmployeeStatus(employee.id, pendingExitStatus, details);
              setPendingExitStatus(null);
            }}
            className="space-y-4"
          >
            <Input
              label="Last Working Day (Optional)"
              type="date"
              value={exitLastWorkingDay}
              onChange={(e) => setExitLastWorkingDay(e.target.value)}
            />
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">
                Reason / Remarks (5–200 chars) *
              </label>
              <textarea
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value.slice(0, 200))}
                rows={3}
                placeholder="Enter resignation, notice period, or termination reason..."
                className="w-full p-2.5 text-xs bg-white border border-[#DDE3EA] rounded-xl text-[#111312] focus:outline-none focus:border-[#111312] resize-none"
                required
              />
              {exitReason.length > 0 && exitReason.trim().length < 5 && (
                <p className="text-[11px] text-[#C62828] mt-1">Minimum 5 characters required.</p>
              )}
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setPendingExitStatus(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={exitReason.trim().length < 5}
                className="bg-[#111312] hover:bg-[#16665b] text-white"
              >
                Confirm Status
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {canEdit && (
        <Modal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          title={`Edit Profile — ${employee.firstName} ${employee.lastName}`}
          description={
            isAdmin
              ? "Update master employee contact and CTC parameters."
              : "Update your personal communication contacts."
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Salutation
                </label>
                <select
                  value={editSalutation}
                  onChange={(e) => setEditSalutation(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                >
                  <option value="">Select (Optional)</option>
                  <option value="Mr.">Mr.</option>
                  <option value="Mrs.">Mrs.</option>
                  <option value="Ms.">Ms.</option>
                  <option value="Mx.">Mx.</option>
                  <option value="Dr.">Dr.</option>
                  <option value="Prof.">Prof.</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <Input
                label="First Name"
                value={editFirstName}
                onChange={(e) => setEditFirstName(e.target.value)}
                error={profileErrors.firstName}
                disabled={!isAdmin}
              />
              <Input
                label="Last Name"
                value={editLastName}
                onChange={(e) => setEditLastName(e.target.value)}
                error={profileErrors.lastName}
                disabled={!isAdmin}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Work Email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                error={profileErrors.email}
                disabled={!isAdmin}
              />
              <Input
                label="Personal Email"
                value={editPersonalEmail}
                onChange={(e) => setEditPersonalEmail(e.target.value)}
                error={profileErrors.personalEmail}
                placeholder="personal@example.com"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Phone Number (10 digits)"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                error={profileErrors.phone}
                placeholder="9876543210"
              />
              <Input
                label="Date of Birth"
                type="date"
                value={editDob}
                max={new Date().toISOString().split("T")[0]}
                onChange={(e) => setEditDob(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Gender
                </label>
                <select
                  value={editGender}
                  onChange={(e) => setEditGender(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                >
                  <option value="">Select (Optional)</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Blood Group
                </label>
                <select
                  value={editBloodGroup}
                  onChange={(e) => setEditBloodGroup(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                >
                  <option value="">Select</option>
                  {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Marital Status
                </label>
                <select
                  value={editMaritalStatus}
                  onChange={(e) => setEditMaritalStatus(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                >
                  <option value="">Select</option>
                  {["Single", "Married", "Divorced", "Widowed"].map((ms) => (
                    <option key={ms} value={ms}>{ms}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Current Address"
                value={editCurrentAddress}
                onChange={(e) => setEditCurrentAddress(e.target.value.slice(0, 250))}
                error={profileErrors.currentAddress}
                placeholder="5–250 characters"
              />
              <Input
                label="Permanent Address"
                value={editPermanentAddress}
                onChange={(e) => setEditPermanentAddress(e.target.value.slice(0, 250))}
                error={profileErrors.permanentAddress}
                placeholder="5–250 characters"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Emergency Contact Name"
                value={editEmergencyName}
                onChange={(e) => setEditEmergencyName(e.target.value)}
                error={profileErrors.emergencyName}
                placeholder="Full name"
              />
              <Input
                label="Emergency Contact Phone"
                value={editEmergencyPhone}
                onChange={(e) => setEditEmergencyPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                error={profileErrors.emergencyPhone}
                placeholder="10 digits"
              />
            </div>

            {isAdmin && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#111312] mb-1">
                      Department
                    </label>
                    <select
                      value={editDeptId}
                      onChange={(e) => {
                        const nextDeptId = e.target.value;
                        setEditDeptId(nextDeptId);
                        if (nextDeptId) {
                          const matches = designations.filter(
                            (d) => d.departmentId === nextDeptId
                          );
                          if (!matches.some((d) => d.id === editDesigId)) {
                            setEditDesigId(matches[0]?.id || "");
                          }
                        }
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                    >
                      <option value="">All Departments</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#111312] mb-1">
                      Designation
                    </label>
                    <select
                      value={editDesigId}
                      onChange={(e) => {
                        const nextDesigId = e.target.value;
                        setEditDesigId(nextDesigId);
                        const desig = designations.find((d) => d.id === nextDesigId);
                        if (desig?.departmentId && desig.departmentId !== editDeptId) {
                          setEditDeptId(desig.departmentId);
                        }
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                    >
                      {(() => {
                        const list = editDeptId
                          ? designations.filter((d) => d.departmentId === editDeptId)
                          : designations;
                        const currentDesig = designations.find((d) => d.id === editDesigId);
                        const showLegacyCurrent =
                          currentDesig &&
                          editDeptId &&
                          currentDesig.departmentId !== editDeptId;
                        return (
                          <>
                            {!editDeptId && <option value="">Select Designation</option>}
                            {showLegacyCurrent && (
                              <option value={currentDesig.id}>
                                {currentDesig.title} (current)
                              </option>
                            )}
                            {list.length === 0 && !showLegacyCurrent && (
                              <option value="">No designations in dept</option>
                            )}
                            {list.map((d) => (
                              <option key={d.id} value={d.id}>
                                {editDeptId
                                  ? d.title
                                  : `${d.title} (${departments.find((dp) => dp.id === d.departmentId)?.name || "—"})`}
                              </option>
                            ))}
                          </>
                        );
                      })()}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#111312] mb-1">
                      Branch / Office
                    </label>
                    <select
                      value={editBranchId}
                      onChange={(e) => setEditBranchId(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.city})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#111312] mb-1">
                      Reporting Manager
                    </label>
                    <select
                      value={editManagerId}
                      onChange={(e) => setEditManagerId(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                    >
                      <option value="">None</option>
                      {employees
                        .filter(
                          (e) =>
                            (e.status === "ACTIVE" || e.status === "PROBATION") &&
                            e.id !== employee.id
                        )
                        .sort((a, b) =>
                          `${a.firstName} ${a.lastName}`.localeCompare(
                            `${b.firstName} ${b.lastName}`
                          )
                        )
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.firstName} {e.lastName}
                            {e.status === "PROBATION" ? " (Probation)" : ""}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#111312] mb-1">
                      Senior Reporting Manager
                    </label>
                    <select
                      value={editSecondaryManagerId}
                      onChange={(e) => setEditSecondaryManagerId(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                    >
                      <option value="">None</option>
                      {getSeniorManagerCandidates(employees, departments, employee.id).map(
                        (e) => (
                          <option key={e.id} value={e.id}>
                            {getLeaderDisplayLabel(e)}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between p-3 rounded-xl border border-[#DDE3EA] bg-[#F8FAFC]">
                    <div>
                      <p className="text-xs font-semibold text-[#111312]">
                        Auto-Mark Attendance Present (Management)
                      </p>
                      <p className="text-[11px] text-[#697586]">
                        When ON, every day of the month is automatically marked Present (P) without biometric punch.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditAutoPresent((v) => !v)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        editAutoPresent
                          ? "bg-emerald-600 text-white"
                          : "bg-gray-200 text-gray-700"
                      }`}
                    >
                      {editAutoPresent ? "ON" : "OFF"}
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-900">Annual CTC (INR)</label>
                    <button
                      type="button"
                      onClick={() => setIsCtcCalculatorOpen(true)}
                      className="text-[11px] font-semibold text-[#111312] hover:text-[#166C61] flex items-center gap-1"
                    >
                      <Calculator className="w-3 h-3" />
                      <span>Calculate Breakdown</span>
                    </button>
                  </div>
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={editAnnualCtc > 0 ? String(editAnnualCtc) : ""}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
                      const nextAnnual = digits ? Number(digits) : 0;
                      setEditAnnualCtc(nextAnnual);
                      setEditMonthlyGross(null);
                      setEditCtc(nextAnnual > 0 ? Math.round(nextAnnual / 12) : 0);
                    }}
                    placeholder="600000"
                    error={profileErrors.ctc}
                  />
                  <div className="text-[11px] text-gray-500 flex justify-between pt-0.5">
                    <span>Gross Monthly Estimate:</span>
                    <span className="font-bold text-gray-950">
                      {formatINR(
                        editMonthlyGross ?? estimateMonthlyGrossFromAnnualCtc(editAnnualCtc)
                      )}{" "}
                      / month
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="PAN Number"
                    value={editPan}
                    onChange={(e) => setEditPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
                    error={profileErrors.pan}
                    placeholder="ABCDE1234F"
                  />
                  <Input
                    label="Aadhaar Number"
                    value={editAadhaar}
                    onChange={(e) => setEditAadhaar(e.target.value.replace(/\D/g, "").slice(0, 12))}
                    error={profileErrors.aadhaar}
                    placeholder="12 digits"
                  />
                  <Input
                    label="EPFO UAN"
                    value={editUan}
                    onChange={(e) => setEditUan(e.target.value.replace(/\D/g, "").slice(0, 12))}
                    error={profileErrors.uan}
                    placeholder="12 digits"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Bank Name"
                    value={editBankName}
                    onChange={(e) => setEditBankName(e.target.value.slice(0, 80))}
                    error={profileErrors.bankName}
                    placeholder="e.g. HDFC Bank"
                  />
                  <Input
                    label="Account Number"
                    value={editBankAccount}
                    onChange={(e) => setEditBankAccount(e.target.value.replace(/\D/g, "").slice(0, 18))}
                    error={profileErrors.bankAccount}
                    placeholder="9–18 digits"
                  />
                  <Input
                    label="IFSC Code"
                    value={editIfsc}
                    onChange={(e) => setEditIfsc(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11))}
                    error={profileErrors.ifsc}
                    placeholder="HDFC0001234"
                  />
                </div>
              </>
            )}
            <div className="pt-4 flex justify-end gap-2.5">
              <Button variant="outline" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                className="bg-[#111312] hover:bg-[#16665b] text-white font-bold"
                onClick={handleSaveProfile}
                disabled={hasProfileErrors}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {isAdmin && (
        <CtcCalculatorModal
          isOpen={isCtcCalculatorOpen}
          onClose={() => setIsCtcCalculatorOpen(false)}
          initialGross={
            editMonthlyGross || estimateMonthlyGrossFromAnnualCtc(editAnnualCtc)
          }
          initialBonusAmount={editJoiningBonusAmount}
          initialBonusFrequency={editJoiningBonusFrequency}
          initialIncludeBonus={editJoiningBonusAmount > 0}
          initialPliAmount={editPliAmount}
          initialPliFrequency={editPliFrequency}
          initialIncludePli={editPliAmount > 0}
          onApply={async (data) => {
            const nextPliAmt = data.bonusAmount > 0 ? data.bonusAmount : 0;
            const nextJoiningAmt =
              (data.joiningBonusAmount ?? 0) > 0 ? data.joiningBonusAmount! : 0;
            setEditAnnualCtc(data.fixedAnnualCtc);
            setEditMonthlyGross(data.monthlyGross);
            setEditCtc(data.fixedMonthlyCtc);
            setEditPliAmount(nextPliAmt);
            setEditPliFrequency(data.bonusFrequency);
            setEditJoiningBonusAmount(nextJoiningAmt);
            setEditJoiningBonusFrequency(data.joiningBonusFrequency ?? "YEARLY");
            try {
              await apiRequest(`/payroll/salary-structures/${employee.id}`, {
                method: "PUT",
                body: JSON.stringify({
                  monthlyCtc: data.fixedMonthlyCtc,
                  annualCtc: data.fixedAnnualCtc,
                  basic: data.basicMonthly,
                  hra: data.hraMonthly,
                  specialAllowance: data.specialMonthly,
                  conveyance: 0,
                  medicalAllowance: 0,
                  bonus: data.bonusAnnual ?? 0,
                  pfEmployee: data.pfMonthly,
                  pfEmployer: data.employerPfMonthly ?? 0,
                  esicEmployee: data.esiMonthly,
                  esicEmployer: data.employerEsiMonthly ?? 0,
                  professionalTax: data.ptMonthly,
                  tdsMonthly: data.tdsMonthly ?? 0,
                  otherDeductions: 0,
                }),
              });
              updateEmployee(employee.id, {
                monthlyCtc: data.fixedMonthlyCtc,
                annualCtc: data.fixedAnnualCtc,
                performanceBonusAmount: nextPliAmt > 0 ? nextPliAmt : (null as any),
                performanceBonusFrequency: nextPliAmt > 0 ? data.bonusFrequency : (null as any),
                joiningBonusAmount: nextJoiningAmt > 0 ? nextJoiningAmt : (null as any),
                joiningBonusFrequency:
                  nextJoiningAmt > 0 ? data.joiningBonusFrequency ?? "YEARLY" : (null as any),
              });
            } catch (err: any) {
              toastError(err?.message || "Failed to save salary structure.");
            }
          }}
        />
      )}

      {isAdmin && (
        <Modal
          isOpen={Boolean(pendingExitStatus)}
          onClose={() => setPendingExitStatus(null)}
          title={`Confirm Status Change — ${pendingExitStatus?.replace("_", " ")}`}
          description={
            pendingExitStatus === "EXITED"
              ? "Marks exit & F&F complete. Login stays deactivated and this employee is automatically hidden from Attendance, Leave, Performance, Payroll Runs, Departments, and the default Directory. Historical payslips and records are preserved."
              : "Provide separation / notice period details for audit compliance."
          }
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!pendingExitStatus || exitReason.trim().length < 5) return;
              const details = exitLastWorkingDay
                ? `${exitReason.trim()} (LWD: ${exitLastWorkingDay})`
                : exitReason.trim();
              await updateEmployeeStatus(employee.id, pendingExitStatus, details);
              setPendingExitStatus(null);
            }}
            className="space-y-4"
          >
            <Input
              label="Last Working Day (Optional)"
              type="date"
              value={exitLastWorkingDay}
              onChange={(e) => setExitLastWorkingDay(e.target.value)}
            />
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">
                Reason / Remarks (5–200 chars) *
              </label>
              <textarea
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value.slice(0, 200))}
                rows={3}
                placeholder="Enter resignation, notice period, or termination reason..."
                className="w-full p-2.5 text-xs bg-white border border-[#DDE3EA] rounded-xl text-[#111312] focus:outline-none focus:border-[#111312] resize-none"
                required
              />
              {exitReason.length > 0 && exitReason.trim().length < 5 && (
                <p className="text-[11px] text-[#C62828] mt-1">Minimum 5 characters required.</p>
              )}
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setPendingExitStatus(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={exitReason.trim().length < 5}
                className="bg-[#111312] hover:bg-[#16665b] text-white"
              >
                Confirm Status
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {canEdit && (
        <Modal
          isOpen={isAddEduOpen}
          onClose={() => setIsAddEduOpen(false)}
          title="Add Educational Qualification"
          description="Add degree, diploma, or certification details."
        >
          <form onSubmit={handleAddEducation} className="space-y-4">
            <Input
              label="Qualification / Degree"
              value={eduClass}
              onChange={(e) => setEduClass(e.target.value.slice(0, 60))}
              error={eduClass ? eduErrors.educationClass : undefined}
              placeholder="e.g. B.Tech Computer Science"
              required
            />
            <Input
              label="Institute / University"
              value={eduSchool}
              onChange={(e) => setEduSchool(e.target.value.slice(0, 100))}
              error={eduSchool ? eduErrors.schoolUniversity : undefined}
              placeholder="e.g. Pune University"
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Specialization / Board"
                value={eduField}
                onChange={(e) => setEduField(e.target.value.slice(0, 80))}
                error={eduField ? eduErrors.boardStudyField : undefined}
                placeholder="e.g. Computer Engineering"
                required
              />
              <Input
                label="Passing Year"
                value={eduYear}
                onChange={(e) => setEduYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
                error={eduYear ? eduErrors.year : undefined}
                placeholder="e.g. 2022"
                required
              />
            </div>
            <div className="pt-3 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setIsAddEduOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                disabled={Object.keys(eduErrors).length > 0}
                className="bg-[#111312] hover:bg-[#16665b] text-white"
              >
                Save Qualification
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {isSelf && (
        <Modal
          isOpen={isPasswordModalOpen}
          onClose={() => setIsPasswordModalOpen(false)}
          title="Change Account Password"
          description="Update your login password (minimum 8 characters)."
        >
          <div className="space-y-4">
            <Input
              label="Current Password"
              type={showCurrentPassword ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              rightIcon={renderEyeToggle(showCurrentPassword, () => setShowCurrentPassword((v) => !v), "current password")}
            />
            <div>
              <Input
                label="New Password"
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                rightIcon={renderEyeToggle(showNewPassword, () => setShowNewPassword((v) => !v), "new password")}
              />
              {(() => {
                const strength = getPasswordStrength(newPassword);
                if (!strength) return null;
                return (
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1.5 w-full bg-[#E6EAF0] rounded-full overflow-hidden">
                      <div className={`h-full ${strength.color} ${strength.width} transition-all duration-200`} />
                    </div>
                    <p className={`text-[11px] font-medium ${strength.text}`}>Strength: {strength.label}</p>
                  </div>
                );
              })()}
            </div>
            <Input
              label="Confirm New Password"
              type={showConfirmPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={confirmPassword && newPassword !== confirmPassword ? "Passwords do not match" : undefined}
              rightIcon={renderEyeToggle(showConfirmPassword, () => setShowConfirmPassword((v) => !v), "confirm password")}
            />
            <div className="pt-4 flex justify-end gap-2.5">
              <Button variant="outline" onClick={() => setIsPasswordModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={isChangingPassword || !currentPassword || newPassword.length < 8 || newPassword !== confirmPassword}
                onClick={async () => {
                  if (newPassword !== confirmPassword) {
                    toast.error("New passwords do not match.");
                    return;
                  }
                  setIsChangingPassword(true);
                  try {
                    await apiRequest("/auth/change-password", {
                      method: "POST",
                      body: JSON.stringify({ currentPassword, newPassword }),
                    });
                    toast.success("Password updated successfully.");
                    setIsPasswordModalOpen(false);
                  } catch (err: any) {
                    toast.error(err?.message || "Failed to update password.");
                  } finally {
                    setIsChangingPassword(false);
                  }
                }}
              >
                {isChangingPassword ? "Updating..." : "Update Password"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {isAdmin && !isSelf && (
        <Modal
          isOpen={isAdminResetModalOpen}
          onClose={() => setIsAdminResetModalOpen(false)}
          title={`Reset Password — ${employee.firstName} ${employee.lastName}`}
          description={`Set a new login password for ${employee.email} (minimum 8 characters).`}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={generateTempPassword}
              >
                Generate Strong Password
              </Button>
              {newPassword && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                  onClick={() => {
                    void navigator.clipboard.writeText(newPassword);
                    toast.success("Password copied to clipboard.");
                  }}
                >
                  Copy
                </Button>
              )}
            </div>
            <div>
              <Input
                label="New Password"
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                rightIcon={renderEyeToggle(showNewPassword, () => setShowNewPassword((v) => !v), "new password")}
              />
              {(() => {
                const strength = getPasswordStrength(newPassword);
                if (!strength) return null;
                return (
                  <div className="mt-1.5 space-y-1">
                    <div className="h-1.5 w-full bg-[#E6EAF0] rounded-full overflow-hidden">
                      <div className={`h-full ${strength.color} ${strength.width} transition-all duration-200`} />
                    </div>
                    <p className={`text-[11px] font-medium ${strength.text}`}>Strength: {strength.label}</p>
                  </div>
                );
              })()}
            </div>
            <Input
              label="Confirm New Password"
              type={showConfirmPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              error={confirmPassword && newPassword !== confirmPassword ? "Passwords do not match" : undefined}
              rightIcon={renderEyeToggle(showConfirmPassword, () => setShowConfirmPassword((v) => !v), "confirm password")}
            />
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E6EAF0]">
              <Button variant="outline" onClick={() => setIsAdminResetModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={isChangingPassword || newPassword.length < 8 || newPassword !== confirmPassword}
                onClick={async () => {
                  if (newPassword !== confirmPassword) {
                    toast.error("New passwords do not match.");
                    return;
                  }
                  setIsChangingPassword(true);
                  try {
                    await apiRequest("/auth/admin/reset-password", {
                      method: "POST",
                      body: JSON.stringify({ employeeId: employee.id, newPassword }),
                    });
                    toast.success(`Password reset for ${employee.firstName} ${employee.lastName}.`);
                    setIsAdminResetModalOpen(false);
                  } catch (err: any) {
                    toast.error(err?.message || "Failed to reset password.");
                  } finally {
                    setIsChangingPassword(false);
                  }
                }}
              >
                {isChangingPassword ? "Resetting..." : "Reset Password"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      <DocumentUploadModal
        isOpen={isUploadDocModalOpen}
        onClose={() => setIsUploadDocModalOpen(false)}
        lockedEmployee={employee}
        onUploaded={(saved) => {
          setProfileDocsOverride((prev) => [
            saved,
            ...(prev ?? contextEmpDocs).filter((d) => d.id !== saved.id),
          ]);
        }}
      />
      <DocumentPreviewModal
        doc={previewDoc}
        ownerLabel={`${employee.firstName} ${employee.lastName} (${employee.employeeCode})`}
        canVerify={isAdmin}
        canDelete={Boolean(previewDoc && (isAdmin || (isSelf && previewDoc.status !== "VERIFIED")))}
        onClose={() => setPreviewDoc(null)}
        onVerify={async (doc, status, rejectionReason) => {
          try {
            const updated = await apiRequest<EmployeeDocument>(
              `/employees/${employee.id}/documents/${doc.id}/verify`,
              {
                method: "PATCH",
                body: JSON.stringify({ status, rejectionReason }),
              }
            );
            setProfileDocsOverride((prev) =>
              (prev ?? contextEmpDocs).map((d) => (d.id === doc.id ? updated : d))
            );
            setPreviewDoc(updated);
            toastSuccess(`Document marked as ${status}.`);
          } catch (err: any) {
            toast.error(err?.message || "Failed to update verification status.");
          }
        }}
        onDelete={(doc) => setDeletingDoc(doc)}
      />
      <ConfirmDialog
        isOpen={!!deletingDoc}
        onClose={() => setDeletingDoc(null)}
        onConfirm={async () => {
          if (!deletingDoc) return;
          try {
            await apiRequest(`/employees/${employee.id}/documents/${deletingDoc.id}`, {
              method: "DELETE",
            });
            setProfileDocsOverride((prev) =>
              (prev ?? contextEmpDocs).filter((d) => d.id !== deletingDoc.id)
            );
            if (previewDoc?.id === deletingDoc.id) setPreviewDoc(null);
            toast.info(`Deleted "${deletingDoc.title}".`);
          } catch (err: any) {
            toast.error(err?.message || "Failed to delete document.");
          }
        }}
        title="Delete Document"
        description={
          deletingDoc
            ? `Permanently delete "${deletingDoc.title}" and its stored file? This action cannot be undone.`
            : ""
        }
        confirmText="Delete"
        variant="danger"
      />
      {isAvatarPickerOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setIsAvatarPickerOpen(false)}
          >
            <div
              className="bg-white rounded-2xl border border-[#DDE3EA] shadow-2xl w-full max-w-md p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#111312]">Choose Profile Avatar</h3>
                  <p className="text-xs text-[#697586]">Pick a FLOU avatar or upload your own photo.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAvatarPickerOpen(false)}
                  className="text-xs font-semibold text-[#697586] hover:text-[#111312] px-2 py-1 rounded-lg hover:bg-gray-100"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-4 gap-3">
                {[
                  { url: "/avatars/flou-avatar-man-1.png", label: "Boy 1" },
                  { url: "/avatars/flou-avatar-man-2.png", label: "Boy 2" },
                  { url: "/avatars/flou-avatar-woman-1.png", label: "Girl 1" },
                  { url: "/avatars/flou-avatar-woman-2.png", label: "Girl 2" },
                ].map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      updateEmployee(employee.id, { avatar: preset.url });
                      setIsAvatarPickerOpen(false);
                    }}
                    className={`rounded-xl p-1 border-2 transition-all hover:scale-105 ${
                      employee.avatar === preset.url
                        ? "border-[#1F8476] ring-2 ring-[#1F8476]/20"
                        : "border-[#DDE3EA] hover:border-[#111312]"
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      className="w-full aspect-square object-cover rounded-lg"
                    />
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                <label className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#111312] hover:bg-[#1F8476] text-white text-xs font-semibold cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploadingAvatar ? "Uploading..." : "Upload from Computer"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={isUploadingAvatar}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        toastError("Please choose an image under 2 MB.");
                        return;
                      }
                      const reader = new FileReader();
                      setIsUploadingAvatar(true);
                      reader.onload = async () => {
                        try {
                          const dataUrl = String(reader.result || "");
                          const res = await apiRequest<{ id: string; url: string }>(
                            `/employees/${employee.id}/avatar/upload`,
                            {
                              method: "POST",
                              body: JSON.stringify({
                                fileName: file.name,
                                mimeType: file.type,
                                dataUrl,
                              }),
                            }
                          );
                          if (res?.url) {
                            updateEmployee(employee.id, { avatar: res.url });
                            toastSuccess("Profile photo updated!");
                            setIsAvatarPickerOpen(false);
                          }
                        } catch (err: any) {
                          toastError(err?.message || "Failed to upload photo.");
                        } finally {
                          setIsUploadingAvatar(false);
                        }
                      };
                      reader.onerror = () => {
                        setIsUploadingAvatar(false);
                        toastError("Could not read selected image.");
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {employee.avatar && (
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={async () => {
                      setIsUploadingAvatar(true);
                      try {
                        await apiRequest(`/employees/${employee.id}/avatar`, { method: "DELETE" });
                        updateEmployee(employee.id, { avatar: "" });
                        toastSuccess("Profile photo removed.");
                        setIsAvatarPickerOpen(false);
                      } catch (err: any) {
                        toastError(err?.message || "Failed to remove photo.");
                      } finally {
                        setIsUploadingAvatar(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
