import React, { useState, useEffect } from "react";
import {
  User,
  Briefcase,
  ShieldCheck,
  CreditCard,
  CheckCircle2,
  X,
  Maximize2,
  Minimize2,
  Calculator,
  Send,
  Copy,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  UserPlus,
  Mail,
  ExternalLink,
} from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Badge } from "../../components/ui/Badge";
import { EmailDeliveryStatus, useHrms } from "../../lib/hrmsContext";
import { getSeniorManagerCandidates, getLeaderDisplayLabel } from "../../lib/orgUtils";
import { useToast } from "../../lib/toastContext";
import { EmploymentStatus, EmploymentType } from "../../types/hrms";
import { formatINR } from "../../lib/utils";
import {
  CtcCalculatorModal,
  BonusFrequency,
  estimateMonthlyGrossFromAnnualCtc,
} from "./CtcCalculatorModal";

export interface AddEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function generateRandomPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#";
  let suffix = "";
  for (let i = 0; i < 8; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `GA@${suffix}`;
}

export function AddEmployeeModal({ isOpen, onClose }: AddEmployeeModalProps) {
  const { departments, designations, branches, employees, shifts, addEmployee } = useHrms();
  const toast = useToast();

  const [onboardingMode, setOnboardingMode] = useState<"QUICK_INVITE" | "DIRECT_ADD">("QUICK_INVITE");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isCtcCalculatorOpen, setIsCtcCalculatorOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showOptionalSections, setShowOptionalSections] = useState<boolean>(false);

  const todayIso = new Date().toISOString().split("T")[0];
  const defaultDeptId = departments[0]?.id || "";
  const defaultDesigId =
    designations.find((d) => d.departmentId === defaultDeptId)?.id ||
    designations[0]?.id ||
    "";
  const defaultBranchId = branches[0]?.id || "";
  const defaultShiftId = shifts[0]?.id || "";
  const defaultManagerId =
    employees.find((e) => e.status === "ACTIVE" || e.status === "PROBATION")?.id ||
    employees[0]?.id ||
    "";

  // --- Shared Success Card State (for both Send Invite & Direct Add) ---
  const [createdSuccessData, setCreatedSuccessData] = useState<{
    mode: "QUICK_INVITE" | "DIRECT_ADD";
    id: string;
    code: string;
    name: string;
    email: string;
    personalEmail?: string;
    tempPass?: string;
    inviteUrl: string;
    emailDelivery?: EmailDeliveryStatus;
  } | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // --- TAB 1: SEND INVITE STATE ---
  const [quickSalutation, setQuickSalutation] = useState<string>("");
  const [quickFirstName, setQuickFirstName] = useState("");
  const [quickLastName, setQuickLastName] = useState("");
  const [quickPersonalEmail, setQuickPersonalEmail] = useState("");
  const [quickWorkEmail, setQuickWorkEmail] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickGender, setQuickGender] = useState<string>("");
  const [quickDeptId, setQuickDeptId] = useState(defaultDeptId);
  const [quickDesigId, setQuickDesigId] = useState(defaultDesigId);
  const [quickBranchId, setQuickBranchId] = useState(defaultBranchId);
  const [quickManagerId, setQuickManagerId] = useState(defaultManagerId);
  const [quickSecondaryManagerId, setQuickSecondaryManagerId] = useState("");
  const [quickJoiningDate, setQuickJoiningDate] = useState(todayIso);
  const [quickEmpType, setQuickEmpType] = useState<EmploymentType>("FULL_TIME");
  const [quickStatus, setQuickStatus] = useState<"PROBATION" | "ACTIVE">("PROBATION");
  const [quickShiftId, setQuickShiftId] = useState(defaultShiftId);
  const [quickAnnualCtc, setQuickAnnualCtc] = useState<number>(600000);
  const [quickMonthlyGross, setQuickMonthlyGross] = useState<number | null>(null);

  // --- TAB 2: DIRECT ADD (HR ADMIN) STATE ---
  const [salutation, setSalutation] = useState<string>("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [personalEmail, setPersonalEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [dob, setDob] = useState("1995-01-01");
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "OTHER">("MALE");
  const [directTempPassword, setDirectTempPassword] = useState<string>(() => generateRandomPassword());
  const [sendDirectEmail, setSendDirectEmail] = useState<boolean>(true);
  const [userRole, setUserRole] = useState<"EMPLOYEE" | "MANAGER" | "HR_ADMIN">("EMPLOYEE");
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>("ACTIVE");

  const [departmentId, setDepartmentId] = useState(defaultDeptId);
  const [designationId, setDesignationId] = useState(defaultDesigId);
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [managerId, setManagerId] = useState(defaultManagerId);
  const [secondaryManagerId, setSecondaryManagerId] = useState("");
  const [joiningDate, setJoiningDate] = useState(todayIso);
  const [employmentType, setEmploymentType] = useState<EmploymentType>("FULL_TIME");
  const [shiftId, setShiftId] = useState(defaultShiftId);
  const [workMode, setWorkMode] = useState<"ON_SITE" | "HYBRID" | "REMOTE">("ON_SITE");

  const [directAnnualCtc, setDirectAnnualCtc] = useState<number>(600000);
  const [directMonthlyGross, setDirectMonthlyGross] = useState<number | null>(null);
  const [performanceBonusAmount, setPerformanceBonusAmount] = useState<number>(0);
  const [performanceBonusFrequency, setPerformanceBonusFrequency] = useState<BonusFrequency>("YEARLY");
  const [joiningBonusAmount, setJoiningBonusAmount] = useState<number>(0);
  const [joiningBonusFrequency, setJoiningBonusFrequency] = useState<BonusFrequency>("YEARLY");

  // Optional Statutory, Bank & Address fields
  const [pan, setPan] = useState("");
  const [aadhaar, setAadhaar] = useState("");
  const [uan, setUan] = useState("");
  const [esicNumber, setEsicNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [presentAddress, setPresentAddress] = useState("");
  const [presentCity, setPresentCity] = useState("");
  const [presentState, setPresentState] = useState("");
  const [presentPincode, setPresentPincode] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactRelation, setEmergencyContactRelation] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");

  useEffect(() => {
    if (!quickDeptId && defaultDeptId) setQuickDeptId(defaultDeptId);
    if (!quickDesigId && defaultDesigId) setQuickDesigId(defaultDesigId);
    if (!quickBranchId && defaultBranchId) setQuickBranchId(defaultBranchId);
    if (!quickShiftId && defaultShiftId) setQuickShiftId(defaultShiftId);
    if (!quickManagerId && defaultManagerId) setQuickManagerId(defaultManagerId);

    if (!departmentId && defaultDeptId) setDepartmentId(defaultDeptId);
    if (!designationId && defaultDesigId) setDesignationId(defaultDesigId);
    if (!branchId && defaultBranchId) setBranchId(defaultBranchId);
    if (!shiftId && defaultShiftId) setShiftId(defaultShiftId);
    if (!managerId && defaultManagerId) setManagerId(defaultManagerId);
  }, [
    defaultDeptId,
    defaultDesigId,
    defaultBranchId,
    defaultShiftId,
    defaultManagerId,
    quickDeptId,
    quickDesigId,
    quickBranchId,
    quickShiftId,
    quickManagerId,
    departmentId,
    designationId,
    branchId,
    shiftId,
    managerId,
  ]);

  if (!isOpen) return null;

  const normalizeGender = (val: string): "MALE" | "FEMALE" | "OTHER" => {
    if (val === "FEMALE" || val === "OTHER" || val === "MALE") return val;
    if (val === "Female") return "FEMALE";
    if (val === "Self-describe" || val === "Non-binary") return "OTHER";
    return "MALE";
  };

  const resetForms = () => {
    setCreatedSuccessData(null);
    setQuickSalutation("");
    setQuickFirstName("");
    setQuickLastName("");
    setQuickPersonalEmail("");
    setQuickWorkEmail("");
    setQuickPhone("");
    setQuickGender("");
    setQuickAnnualCtc(600000);
    setQuickMonthlyGross(null);

    setSalutation("");
    setFirstName("");
    setMiddleName("");
    setLastName("");
    setWorkEmail("");
    setPersonalEmail("");
    setPhone("");
    setDob("1995-01-01");
    setGender("MALE");
    setDirectTempPassword(generateRandomPassword());
    setUserRole("EMPLOYEE");
    setEmploymentStatus("ACTIVE");
    setDirectAnnualCtc(600000);
    setDirectMonthlyGross(null);
    setPerformanceBonusAmount(0);
    setPerformanceBonusFrequency("YEARLY");
    setJoiningBonusAmount(0);
    setJoiningBonusFrequency("YEARLY");
    setPan("");
    setAadhaar("");
    setUan("");
    setEsicNumber("");
    setBankName("");
    setAccountHolderName("");
    setAccountNumber("");
    setIfscCode("");
    setPresentAddress("");
    setPresentCity("");
    setPresentState("");
    setPresentPincode("");
    setEmergencyContactName("");
    setEmergencyContactRelation("");
    setEmergencyContactPhone("");
    setQuickSecondaryManagerId("");
    setSecondaryManagerId("");
    setShowOptionalSections(false);
  };

  const handleCloseModal = () => {
    resetForms();
    onClose();
  };

  const handleQuickInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickFirstName.trim() || !quickLastName.trim() || !quickPersonalEmail.trim()) {
      toast.error("Please provide the candidate's First Name, Last Name, and Personal Email.");
      return;
    }

    const optionalWorkEmail = quickWorkEmail.trim() || undefined;
    const annual = Number(quickAnnualCtc) || 0;
    const monthly = Math.round(annual / 12);

    setIsSubmitting(true);
    try {
      const newEmp = await addEmployee({
        employeeCode: "",
        salutation: (quickSalutation || undefined) as any,
        firstName: quickFirstName.trim(),
        lastName: quickLastName.trim(),
        email: (optionalWorkEmail || "") as string,
        personalEmail: quickPersonalEmail.trim(),
        phone: quickPhone.trim() || "+91 98200 00000",
        gender: normalizeGender(quickGender),
        dob: "1998-01-01",
        avatar: "",
        pan: "",
        aadhaar: "",
        uan: "",
        esicNumber: "",
        bankName: "",
        accountNumber: "",
        ifscCode: "",
        accountHolderName: "",
        departmentId: quickDeptId || defaultDeptId,
        designationId: quickDesigId || defaultDesigId,
        branchId: quickBranchId || defaultBranchId,
        managerId: quickManagerId || undefined,
        secondaryManagerId: quickSecondaryManagerId || undefined,
        joiningDate: quickJoiningDate,
        employmentType: quickEmpType,
        shiftId: quickShiftId || defaultShiftId,
        status: quickStatus,
        onboardingCompleted: quickStatus === "ACTIVE",
        onboardingStatus: quickStatus === "ACTIVE" ? "VERIFIED" : "INVITED",
        monthlyCtc: monthly,
        annualCtc: annual,
        performanceBonusAmount: performanceBonusAmount > 0 ? performanceBonusAmount : undefined,
        performanceBonusFrequency: performanceBonusAmount > 0 ? performanceBonusFrequency : undefined,
        joiningBonusAmount: joiningBonusAmount > 0 ? joiningBonusAmount : undefined,
        joiningBonusFrequency: joiningBonusAmount > 0 ? joiningBonusFrequency : undefined,
        offerLetterAccepted: false,
        policiesAccepted: false,
        sendInviteEmail: false,
      });

      if (!newEmp) return;

      setCreatedSuccessData({
        mode: "QUICK_INVITE",
        id: newEmp.id,
        code: newEmp.employeeCode,
        name: `${newEmp.firstName} ${newEmp.lastName}`,
        email: newEmp.email,
        personalEmail: newEmp.personalEmail || quickPersonalEmail,
        inviteUrl: newEmp.inviteUrl || `${window.location.origin}/onboarding`,
        emailDelivery: newEmp.emailDelivery,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDirectAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !workEmail.trim() || !phone.trim()) {
      toast.error("Please fill in First Name, Last Name, Official Work Email, and Mobile Number.");
      return;
    }

    const tempPassword = directTempPassword.trim() || generateRandomPassword();
    const annual = Number(directAnnualCtc) || 0;
    const monthly = Math.round(annual / 12);

    setIsSubmitting(true);
    try {
      const newEmp = await addEmployee({
        employeeCode: "",
        salutation: (salutation || undefined) as any,
        firstName: firstName.trim(),
        middleName: middleName.trim() || undefined,
        lastName: lastName.trim(),
        email: workEmail.trim(),
        personalEmail: personalEmail.trim() || undefined,
        phone: phone.trim(),
        gender,
        dob: dob || "1995-01-01",
        avatar: "",
        departmentId: departmentId || defaultDeptId,
        designationId: designationId || defaultDesigId,
        branchId: branchId || defaultBranchId,
        managerId: managerId || undefined,
        secondaryManagerId: secondaryManagerId || undefined,
        joiningDate,
        employmentType,
        shiftId: shiftId || defaultShiftId,
        workMode,
        status: employmentStatus,
        onboardingCompleted: true,
        onboardingStatus: "VERIFIED",
        monthlyCtc: monthly,
        annualCtc: annual,
        performanceBonusAmount: performanceBonusAmount > 0 ? performanceBonusAmount : undefined,
        performanceBonusFrequency: performanceBonusAmount > 0 ? performanceBonusFrequency : undefined,
        joiningBonusAmount: joiningBonusAmount > 0 ? joiningBonusAmount : undefined,
        joiningBonusFrequency: joiningBonusAmount > 0 ? joiningBonusFrequency : undefined,
        pan: pan.trim(),
        aadhaar: aadhaar.trim(),
        uan: uan.trim(),
        esicNumber: esicNumber.trim(),
        bankName: bankName.trim(),
        accountHolderName: accountHolderName.trim(),
        accountNumber: accountNumber.trim(),
        ifscCode: ifscCode.trim(),
        presentAddress: presentAddress.trim() || undefined,
        presentCity: presentCity.trim() || undefined,
        presentState: presentState.trim() || undefined,
        presentPincode: presentPincode.trim() || undefined,
        emergencyContactName: emergencyContactName.trim() || undefined,
        emergencyContactRelation: emergencyContactRelation.trim() || undefined,
        emergencyContactPhone: emergencyContactPhone.trim() || undefined,
        offerLetterAccepted: true,
        policiesAccepted: true,
        ...(!sendDirectEmail ? { temporaryPassword: tempPassword } : {}),
        sendInviteEmail: sendDirectEmail,
        userRole,
      } as any);

      if (!newEmp) return;

      setCreatedSuccessData({
        mode: "DIRECT_ADD",
        id: newEmp.id,
        code: newEmp.employeeCode,
        name: `${newEmp.firstName} ${newEmp.lastName}`,
        email: newEmp.email,
        personalEmail: newEmp.personalEmail,
        tempPass: sendDirectEmail ? undefined : tempPassword,
        inviteUrl: newEmp.inviteUrl || `${window.location.origin}/login`,
        emailDelivery: newEmp.emailDelivery,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyCredentials = () => {
    if (!createdSuccessData) return;
    const isInvite = createdSuccessData.mode === "QUICK_INVITE";
    const lines = [
      `Hello ${createdSuccessData.name},`,
      "",
      `Your employee account has been created on GA-HRMS${
        isInvite
          ? ". Use your personal single-use link below to set your password and complete your onboarding details."
          : createdSuccessData.tempPass
          ? "."
          : ". Use your personal activation link below to set your password and sign in."
      }`,
      "",
      `${isInvite ? "Candidate ID" : "Employee ID"}: ${createdSuccessData.code}`,
      `Login Email: ${createdSuccessData.email}`,
      ...(createdSuccessData.tempPass
        ? [`Portal URL: ${createdSuccessData.inviteUrl}`, `Temporary Password: ${createdSuccessData.tempPass}`]
        : [`Personal Activation Link (expires in 72h): ${createdSuccessData.inviteUrl}`]),
      "",
      "Regards,",
      "HR Operations",
    ];
    const msg = lines.join("\n");

    navigator.clipboard.writeText(msg);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  const seniorManagerOptions = [
    { value: "", label: "None" },
    ...getSeniorManagerCandidates(employees, departments).map((e) => ({
      value: e.id,
      label: getLeaderDisplayLabel(e),
    })),
  ];

  const managerOptions = [
    { value: "", label: "No Manager (Top Level)" },
    ...employees
      .filter((e) => e.status === "ACTIVE" || e.status === "PROBATION")
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
      .map((e) => ({
        value: e.id,
        label: `${e.firstName} ${e.lastName} (${e.employeeCode})${e.status === "PROBATION" ? " — Probation" : ""}`,
      })),
  ];

  const quickFilteredDesignations = quickDeptId
    ? designations.filter((d) => d.departmentId === quickDeptId)
    : designations;
  const directFilteredDesignations = departmentId
    ? designations.filter((d) => d.departmentId === departmentId)
    : designations;

  const handleQuickDeptChange = (nextDeptId: string) => {
    setQuickDeptId(nextDeptId);
    if (!nextDeptId) return;
    const matches = designations.filter((d) => d.departmentId === nextDeptId);
    if (!matches.some((d) => d.id === quickDesigId)) {
      setQuickDesigId(matches[0]?.id || "");
    }
  };
  const handleQuickDesigChange = (nextDesigId: string) => {
    setQuickDesigId(nextDesigId);
    const desig = designations.find((d) => d.id === nextDesigId);
    if (desig?.departmentId && desig.departmentId !== quickDeptId) {
      setQuickDeptId(desig.departmentId);
    }
  };

  const handleDirectDeptChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    if (!nextDeptId) return;
    const matches = designations.filter((d) => d.departmentId === nextDeptId);
    if (!matches.some((d) => d.id === designationId)) {
      setDesignationId(matches[0]?.id || "");
    }
  };
  const handleDirectDesigChange = (nextDesigId: string) => {
    setDesignationId(nextDesigId);
    const desig = designations.find((d) => d.id === nextDesigId);
    if (desig?.departmentId && desig.departmentId !== departmentId) {
      setDepartmentId(desig.departmentId);
    }
  };

  const activeAnnualCtc = onboardingMode === "QUICK_INVITE" ? quickAnnualCtc : directAnnualCtc;
  const activeMonthlyGross =
    onboardingMode === "QUICK_INVITE"
      ? quickMonthlyGross ?? estimateMonthlyGrossFromAnnualCtc(Number(quickAnnualCtc) || 0)
      : directMonthlyGross ?? estimateMonthlyGrossFromAnnualCtc(Number(directAnnualCtc) || 0);

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity" onClick={handleCloseModal} />

        <div
          className={`relative flex flex-col bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden z-10 transition-all duration-200 animate-scale-in ${
            isFullscreen ? "w-[98vw] h-[96vh] max-w-none" : "w-full max-w-4xl max-h-[92vh]"
          }`}
        >
          {/* Header */}
          <div className="px-4 py-2.5 border-b border-gray-200 flex items-center justify-between bg-white shrink-0 gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="bg-gray-100 p-0.5 rounded-lg border border-gray-200 flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingMode("QUICK_INVITE");
                    setCreatedSuccessData(null);
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    onboardingMode === "QUICK_INVITE"
                      ? "bg-white text-gray-950 shadow-xs"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  <Send className="w-3.5 h-3.5 text-gray-600" />
                  <span>Send Invite</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingMode("DIRECT_ADD");
                    setCreatedSuccessData(null);
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    onboardingMode === "DIRECT_ADD"
                      ? "bg-white text-gray-950 shadow-xs"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5 text-gray-600" />
                  <span>Direct Add (Skip Invite)</span>
                </button>
              </div>
              <span className="hidden md:inline text-[11px] text-gray-500 truncate">
                {onboardingMode === "QUICK_INVITE"
                  ? "Issues temporary CAND ID until candidate completes onboarding & HR verifies"
                  : "Creates an active, verified employee with official GA ID immediately"}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsCtcCalculatorOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 text-xs font-semibold shadow-2xs transition-colors"
              >
                <Calculator className="w-3 h-3 text-gray-600" />
                <span>CTC Calc</span>
              </button>

              {onboardingMode === "DIRECT_ADD" && (
                <button
                  type="button"
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className="text-gray-400 hover:text-gray-950 p-1 rounded-md hover:bg-gray-100 transition-colors"
                  title={isFullscreen ? "Exit Fullscreen" : "Expand Fullscreen"}
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              )}

              <button
                type="button"
                onClick={handleCloseModal}
                className="text-gray-400 hover:text-gray-950 p-1 rounded-md hover:bg-gray-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {createdSuccessData ? (
            // SHARED SUCCESS CARD
            <div className="p-8 text-center space-y-5 flex-1 overflow-y-auto">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div className="space-y-1">
                <Badge variant="success" size="sm" dot>
                  {createdSuccessData.mode === "QUICK_INVITE" ? "Invite Generated" : "Employee Active"}
                </Badge>
                <h3 className="text-lg font-bold text-gray-950">
                  {createdSuccessData.mode === "QUICK_INVITE"
                    ? "Onboarding Invitation Ready"
                    : "Employee Created Successfully"}
                </h3>
                <p className="text-xs text-gray-500 max-w-md mx-auto">
                  {createdSuccessData.mode === "QUICK_INVITE"
                    ? `An onboarding account has been created for ${createdSuccessData.name}. Share this personal single-use activation link so they can set their own password and complete onboarding.`
                    : `${createdSuccessData.name} is now active in the directory with official ID ${createdSuccessData.code}.`}
                </p>
              </div>

              <div className="max-w-md mx-auto bg-gray-50 p-4 rounded-xl border border-gray-200 text-left text-xs space-y-2.5">
                <div className="flex justify-between items-center pb-2 border-b border-gray-200">
                  <span className="text-gray-500">
                    {createdSuccessData.mode === "QUICK_INVITE" ? "Candidate ID (Pre-boarding):" : "Employee ID:"}
                  </span>
                  <div className="text-right">
                    <span className="font-mono font-bold text-gray-950">{createdSuccessData.code}</span>
                    {createdSuccessData.mode === "QUICK_INVITE" && (
                      <p className="text-[10px] text-gray-500">Official GA ID assigned on verification</p>
                    )}
                  </div>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">Work Email:</span>
                  <span className="font-mono font-medium text-gray-950">
                    {createdSuccessData.email || "Assigned later after Offer Acceptance"}
                  </span>
                </div>
                {createdSuccessData.personalEmail && (
                  <div className="flex justify-between items-center">
                    <span className="text-gray-500">Personal Email:</span>
                    <span className="font-mono text-gray-700">{createdSuccessData.personalEmail}</span>
                  </div>
                )}
                {createdSuccessData.mode === "QUICK_INVITE" && !createdSuccessData.emailDelivery ? (
                  <div className="p-2.5 rounded-lg bg-[#ECFCCB]/60 border border-[#BEF264] text-[#365314] text-xs font-medium text-left">
                    Candidate added to Employee Table. Click <b>Send Offer Letter</b> on their row to preview &amp; send the Offer Letter PDF.
                  </div>
                ) : (
                  <>
                    {createdSuccessData.tempPass ? (
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500">Temporary Password:</span>
                        <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-gray-300 text-gray-950">
                          {createdSuccessData.tempPass}
                        </span>
                      </div>
                    ) : (
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500">Password Setup:</span>
                        <span className="font-semibold text-emerald-700">Set by candidate via link (72h)</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-gray-500 shrink-0">
                        {createdSuccessData.tempPass ? "Portal Link:" : "Activation Link:"}
                      </span>
                      <span className="font-mono text-gray-700 truncate max-w-[230px]" title={createdSuccessData.inviteUrl}>
                        {createdSuccessData.inviteUrl}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {createdSuccessData.emailDelivery && (
                <div
                  className={`max-w-md mx-auto px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 text-left ${
                    createdSuccessData.emailDelivery.sent
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-amber-50 border-amber-200 text-amber-800"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {createdSuccessData.emailDelivery.sent
                        ? createdSuccessData.emailDelivery.mode === "outlook"
                          ? `Sent via Outlook (${createdSuccessData.emailDelivery.sender || "connected"}) to ${createdSuccessData.emailDelivery.recipient}`
                          : createdSuccessData.emailDelivery.mode === "ethereal"
                            ? `Test email sent to ${createdSuccessData.emailDelivery.recipient}`
                            : `Invite email sent to ${createdSuccessData.emailDelivery.recipient}`
                        : `Email not sent (${createdSuccessData.emailDelivery.reason || "SMTP disabled"}) — share credentials manually`}
                    </span>
                  </div>
                  {createdSuccessData.emailDelivery.previewUrl && (
                    <a
                      href={createdSuccessData.emailDelivery.previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                    >
                      <span>Open Preview</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  type="button"
                  onClick={handleCopyCredentials}
                  variant="outline"
                  size="md"
                  leftIcon={isCopied ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                >
                  {isCopied ? "Invite Link Copied" : createdSuccessData.tempPass ? "Copy Credentials" : "Copy Activation Invite"}
                </Button>
                <Button type="button" onClick={handleCloseModal} variant="primary" size="md">
                  Done
                </Button>
              </div>
            </div>
          ) : onboardingMode === "QUICK_INVITE" ? (
            // TAB 1: SEND INVITE FORM
            <form onSubmit={handleQuickInviteSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-gray-700" />
                    <span>Candidate Information</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Select
                      label="Salutation"
                      value={quickSalutation}
                      onChange={(e) => setQuickSalutation(e.target.value)}
                      options={[
                        { value: "", label: "Select (Optional)" },
                        { value: "Mr.", label: "Mr." },
                        { value: "Mrs.", label: "Mrs." },
                        { value: "Ms.", label: "Ms." },
                        { value: "Dr.", label: "Dr." },
                      ]}
                    />
                    <Input
                      label="First Name"
                      value={quickFirstName}
                      onChange={(e) => setQuickFirstName(e.target.value)}
                      placeholder="e.g. Ramesh"
                      required
                    />
                    <Input
                      label="Last Name"
                      value={quickLastName}
                      onChange={(e) => setQuickLastName(e.target.value)}
                      placeholder="e.g. Patil"
                      required
                    />
                  </div>

                  <Input
                    label="Personal Email (For Invite Delivery)"
                    type="email"
                    value={quickPersonalEmail}
                    onChange={(e) => setQuickPersonalEmail(e.target.value)}
                    placeholder="candidate@gmail.com"
                    required
                  />

                  <Input
                    label="Official Work Email (Optional — assigned after Offer Acceptance)"
                    type="email"
                    value={quickWorkEmail}
                    onChange={(e) => setQuickWorkEmail(e.target.value)}
                    placeholder="Leave blank — assign later in Send Credentials"
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Mobile Number"
                      value={quickPhone}
                      onChange={(e) => setQuickPhone(e.target.value)}
                      placeholder="+91 98200 00000"
                      required
                    />
                    <Select
                      label="Gender"
                      value={quickGender}
                      onChange={(e) => setQuickGender(e.target.value)}
                      options={[
                        { value: "", label: "Select (Optional)" },
                        { value: "MALE", label: "Male" },
                        { value: "FEMALE", label: "Female" },
                        { value: "OTHER", label: "Other" },
                      ]}
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-gray-700" />
                    <span>Job Placement & Compensation</span>
                  </h4>

                  <div className="grid grid-cols-2 gap-3">
                    <Select
                      label="Department"
                      value={quickDeptId}
                      onChange={(e) => handleQuickDeptChange(e.target.value)}
                      options={[
                        { value: "", label: "All Departments" },
                        ...departments.map((d) => ({ value: d.id, label: d.name })),
                      ]}
                    />
                    <Select
                      label="Designation"
                      value={quickDesigId}
                      onChange={(e) => handleQuickDesigChange(e.target.value)}
                      options={
                        quickFilteredDesignations.length > 0
                          ? [
                              ...(quickDeptId
                                ? []
                                : [{ value: "", label: "Select Designation" }]),
                              ...quickFilteredDesignations.map((d) => ({
                                value: d.id,
                                label: quickDeptId
                                  ? d.title
                                  : `${d.title} (${departments.find((dp) => dp.id === d.departmentId)?.name || "—"})`,
                              })),
                            ]
                          : [{ value: "", label: "No designations in dept" }]
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Select
                      label="Branch / Office"
                      value={quickBranchId}
                      onChange={(e) => setQuickBranchId(e.target.value)}
                      options={branches.map((b) => ({ value: b.id, label: `${b.name} (${b.city})` }))}
                    />
                    <Select
                      label="Reporting Manager"
                      value={quickManagerId}
                      onChange={(e) => setQuickManagerId(e.target.value)}
                      options={managerOptions}
                    />
                  </div>

                  <Select
                    label="Senior Reporting Manager (Management)"
                    value={quickSecondaryManagerId}
                    onChange={(e) => setQuickSecondaryManagerId(e.target.value)}
                    options={seniorManagerOptions}
                  />

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Input
                      label="Joining Date"
                      type="date"
                      value={quickJoiningDate}
                      onChange={(e) => setQuickJoiningDate(e.target.value)}
                      required
                    />
                    <Select
                      label="Type"
                      value={quickEmpType}
                      onChange={(e) => setQuickEmpType(e.target.value as EmploymentType)}
                      options={[
                        { value: "FULL_TIME", label: "Full Time" },
                        { value: "CONTRACT", label: "Contract" },
                        { value: "INTERN", label: "Intern" },
                      ]}
                    />
                    <Select
                      label="Lifecycle Status"
                      value={quickStatus}
                      onChange={(e) => setQuickStatus(e.target.value as "PROBATION" | "ACTIVE")}
                      options={[
                        { value: "PROBATION", label: "Probation (New Hire)" },
                        { value: "ACTIVE", label: "Active (Confirmed)" },
                      ]}
                    />
                    <Select
                      label="Shift"
                      value={quickShiftId}
                      onChange={(e) => setQuickShiftId(e.target.value)}
                      options={shifts.map((s) => ({ value: s.id, label: s.name }))}
                    />
                  </div>

                  <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-900">Offered Annual CTC (INR)</label>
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
                      value={quickAnnualCtc > 0 ? String(quickAnnualCtc) : ""}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
                        setQuickAnnualCtc(digits ? Number(digits) : 0);
                        setQuickMonthlyGross(null);
                      }}
                      placeholder="Optional (0 if TBD)"
                    />
                    <div className="text-[11px] text-gray-500 flex justify-between pt-0.5">
                      <span>Gross Monthly Estimate:</span>
                      <span className="font-bold text-gray-950">
                        {formatINR(quickMonthlyGross ?? estimateMonthlyGrossFromAnnualCtc(quickAnnualCtc))} / month
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-200 flex items-center justify-between">
                <Button type="button" onClick={handleCloseModal} variant="outline" size="md">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={isSubmitting}
                  rightIcon={<Send className="w-4 h-4" />}
                >
                  {isSubmitting ? "Creating Candidate..." : "Create Candidate & Generate Invite"}
                </Button>
              </div>
            </form>
          ) : (
            // TAB 2: CLEAN HR DIRECT ADD FORM
            <form onSubmit={handleDirectAddSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Section 1: Identity & Login Access */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-gray-700" />
                  <span>1. Employee Identity & Portal Access</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Select
                    label="Salutation"
                    value={salutation}
                    onChange={(e) => setSalutation(e.target.value)}
                    options={[
                      { value: "", label: "Optional" },
                      { value: "Mr.", label: "Mr." },
                      { value: "Mrs.", label: "Mrs." },
                      { value: "Ms.", label: "Ms." },
                      { value: "Dr.", label: "Dr." },
                    ]}
                  />
                  <Input
                    label="First Name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    required
                  />
                  <Input
                    label="Middle Name"
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                    placeholder="Optional"
                  />
                  <Input
                    label="Last Name (Optional)"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Optional"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Official Work Email (Optional)"
                    type="email"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="Optional (e.g. name@gryphonacademy.co.in)"
                  />
                  <Input
                    label="Personal Email"
                    type="email"
                    value={personalEmail}
                    onChange={(e) => setPersonalEmail(e.target.value)}
                    placeholder="Optional"
                  />
                  <Input
                    label="Mobile Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98200 00000"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <Input
                    label="Date of Birth"
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                  />
                  <Select
                    label="Gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE" | "OTHER")}
                    options={[
                      { value: "MALE", label: "Male" },
                      { value: "FEMALE", label: "Female" },
                      { value: "OTHER", label: "Other" },
                    ]}
                  />
                  <Select
                    label="Portal Role"
                    value={userRole}
                    onChange={(e) => setUserRole(e.target.value as "EMPLOYEE" | "MANAGER" | "HR_ADMIN")}
                    options={[
                      { value: "EMPLOYEE", label: "Employee" },
                      { value: "MANAGER", label: "Manager" },
                      { value: "HR_ADMIN", label: "HR Admin" },
                    ]}
                  />
                  <Select
                    label="Employment Status"
                    value={employmentStatus}
                    onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus)}
                    options={[
                      { value: "ACTIVE", label: "Active (Confirmed)" },
                      { value: "PROBATION", label: "Probation" },
                    ]}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <Input
                    label="Manual Initial Password (Only if Email Unchecked)"
                    value={directTempPassword}
                    onChange={(e) => setDirectTempPassword(e.target.value)}
                    disabled={sendDirectEmail}
                    helperText={
                      sendDirectEmail
                        ? "Email checked: employee sets their own password via single-use link."
                        : "Share this temporary password manually for first login."
                    }
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setDirectTempPassword(generateRandomPassword())}
                        disabled={sendDirectEmail}
                        title="Generate random password"
                        className="text-gray-500 hover:text-gray-900 disabled:opacity-40"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    }
                  />
                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-gray-200 bg-gray-50 cursor-pointer text-xs font-medium text-gray-800">
                    <input
                      type="checkbox"
                      checked={sendDirectEmail}
                      onChange={(e) => setSendDirectEmail(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-300"
                    />
                    <span>Send single-use password-setup activation email</span>
                  </label>
                </div>
              </div>

              {/* Section 2: Job Placement, Shift & Compensation */}
              <div className="pt-4 border-t border-gray-200 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-gray-700" />
                  <span>2. Job Placement, Shift & Compensation</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Select
                    label="Department"
                    value={departmentId}
                    onChange={(e) => handleDirectDeptChange(e.target.value)}
                    options={[
                      { value: "", label: "All Departments" },
                      ...departments.map((d) => ({ value: d.id, label: d.name })),
                    ]}
                  />
                  <Select
                    label="Designation"
                    value={designationId}
                    onChange={(e) => handleDirectDesigChange(e.target.value)}
                    options={
                      directFilteredDesignations.length > 0
                        ? [
                            ...(departmentId
                              ? []
                              : [{ value: "", label: "Select Designation" }]),
                            ...directFilteredDesignations.map((d) => ({
                              value: d.id,
                              label: departmentId
                                ? d.title
                                : `${d.title} (${departments.find((dp) => dp.id === d.departmentId)?.name || "—"})`,
                            })),
                          ]
                        : [{ value: "", label: "No designations in dept" }]
                    }
                  />
                  <Select
                    label="Branch / Office"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    options={branches.map((b) => ({ value: b.id, label: `${b.name} (${b.city})` }))}
                  />
                  <Select
                    label="Reporting Manager"
                    value={managerId}
                    onChange={(e) => setManagerId(e.target.value)}
                    options={managerOptions}
                  />
                  <Select
                    label="Senior Reporting Manager (Management)"
                    value={secondaryManagerId}
                    onChange={(e) => setSecondaryManagerId(e.target.value)}
                    options={seniorManagerOptions}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Input
                    label="Joining Date"
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    required
                  />
                  <Select
                    label="Employment Type"
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                    options={[
                      { value: "FULL_TIME", label: "Full Time Permanent" },
                      { value: "CONTRACT", label: "Contract" },
                      { value: "INTERN", label: "Intern" },
                    ]}
                  />
                  <Select
                    label="Assigned Shift"
                    value={shiftId}
                    onChange={(e) => setShiftId(e.target.value)}
                    options={shifts.map((s) => ({ value: s.id, label: s.name }))}
                  />
                  <Select
                    label="Work Mode"
                    value={workMode}
                    onChange={(e) => setWorkMode(e.target.value as "ON_SITE" | "HYBRID" | "REMOTE")}
                    options={[
                      { value: "ON_SITE", label: "On-site" },
                      { value: "HYBRID", label: "Hybrid" },
                      { value: "REMOTE", label: "Remote" },
                    ]}
                  />
                </div>

                <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="space-y-1.5">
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
                      value={directAnnualCtc > 0 ? String(directAnnualCtc) : ""}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
                        setDirectAnnualCtc(digits ? Number(digits) : 0);
                        setDirectMonthlyGross(null);
                      }}
                      placeholder="Optional (0 if TBD)"
                    />
                  </div>
                  <div className="space-y-1 text-xs bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex justify-between text-gray-500">
                      <span>Annual CTC:</span>
                      <span className="font-bold text-gray-950">
                        {formatINR(directAnnualCtc)} ({(directAnnualCtc / 100000).toFixed(2)} LPA)
                      </span>
                    </div>
                    <div className="flex justify-between text-gray-500">
                      <span>Monthly Fixed Gross:</span>
                      <span className="font-bold text-gray-950">
                        {formatINR(directMonthlyGross ?? estimateMonthlyGrossFromAnnualCtc(directAnnualCtc))} / mo
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Statutory, Bank & Address (Collapsible Optional) */}
              <div className="pt-4 border-t border-gray-200 space-y-4">
                <button
                  type="button"
                  onClick={() => setShowOptionalSections((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-gray-500 hover:text-gray-900 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-gray-700" />
                    <span>3. Statutory IDs, Bank & Address (Optional)</span>
                  </span>
                  {showOptionalSections ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showOptionalSections && (
                  <div className="space-y-4 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <Input label="PAN Number" value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} placeholder="ABCDE1234F" />
                      <Input label="Aadhaar Number" value={aadhaar} onChange={(e) => setAadhaar(e.target.value)} placeholder="XXXX XXXX XXXX" />
                      <Input label="EPFO UAN" value={uan} onChange={(e) => setUan(e.target.value)} placeholder="12-digit UAN" />
                      <Input label="ESIC Number" value={esicNumber} onChange={(e) => setEsicNumber(e.target.value)} placeholder="Optional" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <Input label="Bank Name" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. HDFC Bank" />
                      <Input label="Account Holder" value={accountHolderName} onChange={(e) => setAccountHolderName(e.target.value)} placeholder="As per bank records" />
                      <Input label="Account Number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Account number" />
                      <Input label="IFSC Code" value={ifscCode} onChange={(e) => setIfscCode(e.target.value.toUpperCase())} placeholder="HDFC0000001" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <Input label="Present Address" value={presentAddress} onChange={(e) => setPresentAddress(e.target.value)} placeholder="Street / Locality" />
                      <Input label="City" value={presentCity} onChange={(e) => setPresentCity(e.target.value)} placeholder="City" />
                      <Input label="State" value={presentState} onChange={(e) => setPresentState(e.target.value)} placeholder="State" />
                      <Input label="Pincode" value={presentPincode} onChange={(e) => setPresentPincode(e.target.value)} placeholder="411045" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <Input label="Emergency Contact Name" value={emergencyContactName} onChange={(e) => setEmergencyContactName(e.target.value)} placeholder="Contact person" />
                      <Input label="Relationship" value={emergencyContactRelation} onChange={(e) => setEmergencyContactRelation(e.target.value)} placeholder="e.g. Father / Spouse" />
                      <Input label="Emergency Phone" value={emergencyContactPhone} onChange={(e) => setEmergencyContactPhone(e.target.value)} placeholder="+91 98200 00000" />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-gray-200 flex items-center justify-between">
                <Button type="button" onClick={handleCloseModal} variant="outline" size="md">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={isSubmitting}
                  leftIcon={<ShieldCheck className="w-4 h-4" />}
                >
                  {isSubmitting ? "Creating Employee..." : "Create Active Employee (Assign GA ID)"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>

      <CtcCalculatorModal
        isOpen={isCtcCalculatorOpen}
        onClose={() => setIsCtcCalculatorOpen(false)}
        initialGross={activeMonthlyGross || estimateMonthlyGrossFromAnnualCtc(activeAnnualCtc)}
        initialBonusAmount={joiningBonusAmount}
        initialBonusFrequency={joiningBonusFrequency}
        initialIncludeBonus={joiningBonusAmount > 0}
        initialPliAmount={performanceBonusAmount}
        initialPliFrequency={performanceBonusFrequency}
        initialIncludePli={performanceBonusAmount > 0}
        onApply={(data) => {
          if (onboardingMode === "QUICK_INVITE") {
            setQuickAnnualCtc(data.annualCtc);
            setQuickMonthlyGross(data.monthlyGross);
          } else {
            setDirectAnnualCtc(data.annualCtc);
            setDirectMonthlyGross(data.monthlyGross);
          }
          setPerformanceBonusAmount(data.bonusAmount);
          setPerformanceBonusFrequency(data.bonusFrequency);
          setJoiningBonusAmount(data.joiningBonusAmount ?? 0);
          setJoiningBonusFrequency(data.joiningBonusFrequency ?? "YEARLY");
        }}
      />
    </>
  );
}
