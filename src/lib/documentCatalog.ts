import { DocumentCategory, EmployeeDocument } from "../types/hrms";

export interface DocumentSubtypeMeta {
  code: string;
  label: string;
  hasExpiry?: boolean;
  mandatory?: boolean;
}

export interface DocumentCategoryMeta {
  id: DocumentCategory;
  label: string;
  shortLabel: string;
  badgeClass: string;
  subtypes: DocumentSubtypeMeta[];
}

export const DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_ACCEPT_ATTR =
  ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv";
export const ALLOWED_DOC_EXTENSIONS = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".csv",
];

export const DOCUMENT_CATEGORIES: DocumentCategoryMeta[] = [
  {
    id: "IDENTITY",
    label: "Identity & KYC",
    shortLabel: "Identity",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    subtypes: [
      { code: "AADHAAR", label: "Aadhaar Card (Front / Back / Masked)", mandatory: true },
      { code: "PAN_CARD", label: "PAN Card", mandatory: true },
      { code: "PASSPORT", label: "Passport", hasExpiry: true },
      { code: "DRIVING_LICENSE", label: "Driving License", hasExpiry: true },
      { code: "VOTER_ID", label: "Voter ID Card" },
      { code: "ADDRESS_PROOF", label: "Address Proof (Utility Bill / Rent Agreement)" },
      { code: "PHOTOGRAPH", label: "Passport-Size Photograph", mandatory: true },
    ],
  },
  {
    id: "EMPLOYMENT",
    label: "Employment & Letters",
    shortLabel: "Employment",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    subtypes: [
      { code: "OFFER_LETTER", label: "Offer Letter", mandatory: true },
      { code: "APPOINTMENT_LETTER", label: "Appointment Letter" },
      { code: "EMPLOYMENT_CONTRACT", label: "Employment Contract / Agreement" },
      { code: "CONFIRMATION_LETTER", label: "Probation / Confirmation Letter" },
      { code: "INCREMENT_LETTER", label: "Promotion / Increment Letter" },
      { code: "TRANSFER_LETTER", label: "Transfer Letter" },
      { code: "WARNING_PIP_LETTER", label: "Warning / PIP Letter" },
      { code: "RESIGNATION_ACCEPTANCE", label: "Resignation Acceptance Letter" },
      { code: "RELIEVING_LETTER_SELF", label: "Relieving Letter" },
      { code: "EXPERIENCE_CERT_SELF", label: "Experience Certificate" },
      { code: "FNF_STATEMENT", label: "Full & Final (F&F) Statement" },
    ],
  },
  {
    id: "PAYROLL",
    label: "Payroll & Tax",
    shortLabel: "Payroll",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
    subtypes: [
      { code: "CANCELLED_CHEQUE", label: "Cancelled Cheque / Bank Passbook Proof", mandatory: true },
      { code: "FORM_16", label: "Form 16 (Part A & B)" },
      { code: "FORM_12BB", label: "Form 12BB / Tax Declaration" },
      { code: "INVESTMENT_PROOF", label: "Investment Proofs (80C / 80D / HRA)" },
      { code: "PF_FORM_11", label: "PF / UAN Passbook / Form 11" },
      { code: "ESIC_DECLARATION", label: "ESIC Declaration" },
      { code: "BONUS_LETTER", label: "Bonus / Incentive Letter" },
    ],
  },
  {
    id: "ACADEMIC",
    label: "Academic & Certifications",
    shortLabel: "Academic",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
    subtypes: [
      { code: "MARKSHEET_10", label: "10th Marksheet & Certificate" },
      { code: "MARKSHEET_12", label: "12th / HSC Marksheet & Certificate" },
      { code: "GRADUATION_DEGREE", label: "Graduation Degree / Marksheets", mandatory: true },
      { code: "POST_GRADUATION", label: "Post-Graduation Degree / Marksheets" },
      { code: "DIPLOMA", label: "Diploma / Vocational Certificate" },
      { code: "PROFESSIONAL_CERT", label: "Professional Certification", hasExpiry: true },
      { code: "TRAINING_CERT", label: "Skill / Training Certificate" },
    ],
  },
  {
    id: "EXPERIENCE",
    label: "Prior Experience & BGV",
    shortLabel: "Experience",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    subtypes: [
      { code: "PREV_OFFER_LETTER", label: "Previous Offer / Appointment Letter" },
      { code: "PREV_RELIEVING_LETTER", label: "Previous Relieving Letter" },
      { code: "PREV_EXPERIENCE_CERT", label: "Previous Experience Certificate" },
      { code: "PREV_SALARY_SLIPS", label: "Last 3 Months Salary Slips" },
      { code: "PREV_FNF", label: "Previous Full & Final Letter" },
      { code: "BGV_REPORT", label: "Background Verification (BGV) Report" },
    ],
  },
  {
    id: "COMPLIANCE",
    label: "Compliance & Legal",
    shortLabel: "Compliance",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    subtypes: [
      { code: "SIGNED_NDA", label: "Signed NDA (Non-Disclosure Agreement)", mandatory: true },
      { code: "CODE_OF_CONDUCT", label: "Code of Conduct Acknowledgement" },
      { code: "POSH_ACK", label: "POSH Policy Acknowledgement" },
      { code: "IT_ASSET_UNDERTAKING", label: "IT / Asset Usage Undertaking" },
      { code: "CONFLICT_OF_INTEREST", label: "Conflict of Interest Declaration" },
      { code: "SERVICE_BOND", label: "Service Bond / Agreement", hasExpiry: true },
      { code: "POLICE_VERIFICATION", label: "Police Verification Certificate" },
    ],
  },
  {
    id: "INSURANCE",
    label: "Medical & Insurance",
    shortLabel: "Insurance",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    subtypes: [
      { code: "MEDICAL_FITNESS", label: "Medical Fitness Certificate" },
      { code: "HEALTH_INSURANCE_CARD", label: "Group Health Insurance Card / Policy", hasExpiry: true },
      { code: "NOMINEE_FORM", label: "Nominee Declaration (Gratuity / PF / Insurance)" },
      { code: "LIFE_ACCIDENT_COVER", label: "Accident / Life Cover Document", hasExpiry: true },
      { code: "VACCINATION_RECORD", label: "Vaccination / Health Record" },
    ],
  },
  {
    id: "COMPANY_POLICY",
    label: "Company Policies & Circulars",
    shortLabel: "Policies",
    badgeClass: "bg-[#111312]/10 text-[#111312] border-[#111312]/30",
    subtypes: [
      { code: "EMPLOYEE_HANDBOOK", label: "Employee Handbook" },
      { code: "LEAVE_ATTENDANCE_POLICY", label: "Leave & Attendance Policy" },
      { code: "HR_POLICY_MANUAL", label: "HR Policy Manual" },
      { code: "POSH_POLICY", label: "POSH Policy" },
      { code: "TRAVEL_EXPENSE_POLICY", label: "Travel & Expense Policy" },
      { code: "HOLIDAY_CALENDAR", label: "Holiday Calendar PDF" },
      { code: "CIRCULAR_MEMO", label: "General Circular / Memo" },
    ],
  },
  {
    id: "OTHER",
    label: "Other Records",
    shortLabel: "Other",
    badgeClass: "bg-gray-100 text-[#4B5D6B] border-gray-200",
    subtypes: [{ code: "CUSTOM", label: "Custom Corporate Document" }],
  },
];

export const MANDATORY_CHECKLIST = DOCUMENT_CATEGORIES.flatMap((cat) =>
  cat.subtypes
    .filter((st) => st.mandatory)
    .map((st) => ({
      category: cat.id,
      code: st.code,
      label: st.label,
    }))
);

export function getCategoryMeta(category: string): DocumentCategoryMeta {
  return (
    DOCUMENT_CATEGORIES.find((c) => c.id === category) ||
    DOCUMENT_CATEGORIES[DOCUMENT_CATEGORIES.length - 1]
  );
}

export function getSubtypeLabel(category: string, code?: string | null): string | null {
  if (!code) return null;
  const meta = getCategoryMeta(category);
  return meta.subtypes.find((s) => s.code === code)?.label || code;
}

export function hasRealFile(doc: Pick<EmployeeDocument, "r2Key">): boolean {
  return Boolean(doc.r2Key && doc.r2Key.startsWith("http"));
}

export function getDownloadUrl(url: string): string {
  if (!url) return "";
  if (url.includes("/api/onboarding/files/")) {
    return url.includes("?") ? `${url}&download=1` : `${url}?download=1`;
  }
  return url;
}

export function getExpiryState(
  expiryDate?: string | null
): "NONE" | "OK" | "EXPIRING_SOON" | "EXPIRED" {
  if (!expiryDate) return "NONE";
  const target = new Date(`${expiryDate.slice(0, 10)}T23:59:59`);
  if (Number.isNaN(target.getTime())) return "NONE";
  const diffDays = (target.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return "EXPIRED";
  if (diffDays <= 30) return "EXPIRING_SOON";
  return "OK";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function shortFileFormat(mimeOrName?: string | null): string {
  if (!mimeOrName) return "FILE";
  const v = mimeOrName.toLowerCase();
  if (v.includes("pdf")) return "PDF";
  if (v.includes("jpeg") || v.includes("jpg")) return "JPG";
  if (v.includes("png")) return "PNG";
  if (v.includes("webp")) return "WEBP";
  if (v.includes("wordprocessingml") || v.endsWith(".docx")) return "DOCX";
  if (v.includes("msword") || v.endsWith(".doc")) return "DOC";
  if (v.includes("spreadsheetml") || v.endsWith(".xlsx")) return "XLSX";
  if (v.includes("ms-excel") || v.endsWith(".xls")) return "XLS";
  if (v.includes("csv")) return "CSV";
  if (v.includes("image")) return "IMG";
  return mimeOrName.slice(0, 6).toUpperCase();
}

