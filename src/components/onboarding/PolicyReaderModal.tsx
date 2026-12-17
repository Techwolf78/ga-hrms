import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, FileText, ArrowDown, X } from "lucide-react";

export interface PolicyContent {
  fieldName: string;
  version: string;
  documentType: string;
  policyOwner: string;
  effectiveDate: string;
  title: string;
  subtitle: string;
  sections: Array<{ heading: string; body: string }>;
}

export const POLICY_CONTENTS: Record<string, PolicyContent> = {
  codeOfConduct: {
    fieldName: "codeOfConduct",
    version: "1.0",
    documentType: "Company Policy",
    policyOwner: "Human Resources Department",
    effectiveDate: "As approved by Management",
    title: "Code of Business Conduct & Ethics",
    subtitle: "Gryphon Academy Private Limited • Mandatory – All Employees",
    sections: [
      {
        heading: "1. Purpose",
        body: "Gryphon Academy Private Limited is committed to maintaining a professional, ethical, respectful and accountable working environment. This Code of Business Conduct & Ethics establishes the standards of behaviour and professional responsibility expected from every employee. Every employee represents the organisation through their conduct, communication, decisions and professional interactions.",
      },
      {
        heading: "2. Scope and Applicability",
        body: "This policy applies to permanent and full-time employees, probationary and contractual employees, interns and trainees, managers, team leaders, department heads, and any individual authorised to represent the organisation.",
      },
      {
        heading: "3. Professional Conduct",
        body: "Employees are expected to maintain professional behaviour and workplace discipline; treat colleagues, management, clients, students, partners and visitors with respect; perform assigned responsibilities honestly; communicate professionally; follow reasonable and lawful instructions; maintain punctuality; cooperate with colleagues; take ownership of tasks; and avoid misleading statements or misrepresentation.",
      },
      {
        heading: "4. Integrity and Honesty",
        body: "Employees must maintain honesty in all official activities, including reporting work progress accurately, providing genuine information in official records, recording attendance truthfully, submitting authentic expense claims, and communicating accurately with customers, students and partners. Falsification, fraud or dishonesty may result in disciplinary action.",
      },
      {
        heading: "5. Conflict of Interest",
        body: "Employees must avoid situations where personal interests conflict, or appear to conflict, with the interests of the organisation. Disclose any personal or financial interest that may influence professional decisions, avoid using official position for personal benefit, and obtain management approval before engaging in conflicting activities.",
      },
      {
        heading: "6. Confidentiality and Professional Discretion",
        body: "Employees must protect confidential business information, internal discussions, employee information, student records, financial information, technical information and other non-public organisational data. Detailed requirements are governed by the Non-Disclosure & Confidentiality Agreement.",
      },
      {
        heading: "7. Workplace Respect and Anti-Harassment",
        body: "Employees must not engage in harassment, bullying, intimidation, discrimination, unfair treatment, verbal abuse, threats or personal attacks. All employees must comply with the organisation's Prevention of Sexual Harassment (POSH) Policy.",
      },
      {
        heading: "8. Responsible Use of Company Resources",
        body: "Company resources, including computers, software, internet access, email accounts, communication tools, documents and equipment, must be used responsibly and primarily for authorised business purposes.",
      },
      {
        heading: "9. Compliance with Policies and Instructions",
        body: "Employees are responsible for understanding and complying with applicable company policies, procedures, security requirements and operational guidelines. Contact your reporting manager or HR for clarification.",
      },
      {
        heading: "10. Reporting Violations",
        body: "Employees are encouraged to report suspected misconduct, unethical behaviour, fraud or policy violations through management or HR channels. Retaliation against an employee for making a genuine report is not permitted.",
      },
      {
        heading: "11. Consequences of Violation",
        body: "Violations of this Code may result in corrective or disciplinary action, including counselling, written warnings, formal disciplinary proceedings or other measures permitted under applicable law and company policy.",
      },
      {
        heading: "12. Employee Acknowledgement",
        body: "I hereby confirm that I have read and understood the Code of Business Conduct & Ethics, understand the professional and ethical standards expected from me, agree to conduct myself in accordance with this policy, and understand that violations may result in disciplinary action.",
      },
    ],
  },
  ndaAccepted: {
    fieldName: "ndaAccepted",
    version: "1.0",
    documentType: "Confidentiality Agreement",
    policyOwner: "Human Resources / Management",
    effectiveDate: "As approved by Management",
    title: "Non-Disclosure & Confidentiality Agreement (NDA)",
    subtitle: "Gryphon Academy Private Limited • Mandatory – All Employees",
    sections: [
      {
        heading: "1. Purpose",
        body: "During the course of employment, employees may gain access to confidential, proprietary and sensitive information belonging to Gryphon Academy Private Limited, its employees, students, customers, clients, vendors, partners and other associated entities. This agreement establishes the employee's obligation to protect such information.",
      },
      {
        heading: "2. Definition of Confidential Information",
        body: "Confidential Information includes: (A) Business Information (strategies, reports, financials, budgets, pricing, vendor/partner/client details, processes); (B) Employee & HR Information (personal details, compensation, appraisals, HR records); (C) Student & Customer Information (personal details, training/assessment/placement records, databases); and (D) Technical & Digital Information (source code, architecture, database credentials, API keys, tokens, passwords, infrastructure and security procedures).",
      },
      {
        heading: "3. Employee Confidentiality Obligations",
        body: "The employee agrees to maintain strict confidentiality, access information only for assigned duties, not disclose to unauthorised individuals, not share via personal email or messaging apps, not copy/transfer records without authorisation, not publish internal info on social media, not use for personal benefit, and immediately report any suspected data leakage or security incident.",
      },
      {
        heading: "4. Passwords and Access Credentials",
        body: "Employees must protect all assigned passwords, credentials and tokens. Do not share passwords, store credentials in unauthorised locations, bypass security controls, use another employee's account, or access systems beyond assigned permissions.",
      },
      {
        heading: "5. External Communication and Disclosure",
        body: "Employees must not independently disclose company information to external parties, media, competitors or vendors unless specifically authorised. Nothing prevents disclosures required by law or a competent authority.",
      },
      {
        heading: "6. Ownership of Confidential Information",
        body: "All confidential records, documents, databases, reports and business information created, received or maintained in the course of employment remain subject to the organisation's ownership and usage rights.",
      },
      {
        heading: "7. Exclusions",
        body: "Obligations do not apply to information lawfully in the public domain without breach, already lawfully known without restriction, independently developed without using company confidential information, or lawfully received from a third party without confidentiality obligations.",
      },
      {
        heading: "8. Return and Deletion of Information",
        body: "Upon resignation, termination or request, employees must return company documents and equipment, transfer official files to company systems, surrender access credentials, and delete unauthorised copies from personal devices.",
      },
      {
        heading: "9. Duration of Confidentiality",
        body: "Obligations continue throughout employment and after the employment relationship ends, for as long as the information remains confidential or protected under applicable law.",
      },
      {
        heading: "10. Breach and Consequences",
        body: "Unauthorised disclosure, misuse, copying or transfer of confidential information may result in disciplinary action and, where legally justified, civil or other legal proceedings.",
      },
      {
        heading: "11. Employee Declaration",
        body: "I hereby confirm that I understand the importance of protecting organisational confidential information, agree not to disclose or misuse it during or after my employment, will access it only for authorised purposes, and will return all materials upon separation.",
      },
    ],
  },
  ipAgreement: {
    fieldName: "ipAgreement",
    version: "1.0",
    documentType: "Intellectual Property Agreement",
    policyOwner: "Management / Human Resources",
    effectiveDate: "As approved by Management",
    title: "Intellectual Property & Work Product Ownership Agreement",
    subtitle: "Gryphon Academy Private Limited • Mandatory – All Employees",
    sections: [
      {
        heading: "1. Purpose",
        body: "This agreement establishes the ownership, usage and protection requirements for intellectual property and work products created by employees during their employment with Gryphon Academy Private Limited.",
      },
      {
        heading: "2. Scope of Intellectual Property",
        body: "Includes: (A) Software & Technology (source code, web/mobile apps, modules, database designs, APIs, scripts, technical docs); (B) Business & Operational Materials (strategies, frameworks, reports, proposals, workflows); (C) Training & Educational Materials (modules, course content, question banks, videos, methodologies); and (D) Creative & Design Work (graphics, marketing assets, brand designs, publications).",
      },
      {
        heading: "3. Ownership of Work Created During Employment",
        body: "Subject to applicable law, intellectual property created within the scope of assigned employment responsibilities, specifically commissioned by the organisation, using substantial company resources/confidential info, or as part of an assigned company project shall be owned by the organisation.",
      },
      {
        heading: "4. Employee Responsibilities",
        body: "Employees agree to maintain work products in authorised company systems, follow approved procedures, not transfer source code/IP to personal accounts, not publish company materials without authorisation, not reuse proprietary materials externally, and cooperate with ownership formalities.",
      },
      {
        heading: "5. Use of Third-Party Materials",
        body: "Third-party software, libraries, images, templates, datasets and fonts must be used in accordance with applicable licences. Do not use pirated/unauthorised software or introduce incompatible open-source components without approval.",
      },
      {
        heading: "6. Pre-Existing Intellectual Property",
        body: "Any IP independently developed and owned by an employee before joining remains the employee's property, provided it is properly identified and disclosed if intended to be incorporated into company work.",
      },
      {
        heading: "7. Personal Projects and Independent Work",
        body: "Independent projects outside working hours are permitted subject to compliance with employment obligations, no misuse of company confidential info or resources, no third-party infringement, and no material conflict of interest.",
      },
      {
        heading: "8. Moral Rights and Legal Formalities",
        body: "To the extent permitted by applicable law, employees agree to provide reasonable cooperation for assignments, registrations and formalities required to protect the organisation's intellectual property.",
      },
      {
        heading: "9. Disclosure and Protection",
        body: "Employees must promptly inform management of any suspected unauthorised copying, distribution or infringement involving company-owned intellectual property.",
      },
      {
        heading: "10. Separation from Employment",
        body: "Upon separation, employees must hand over all work products and project documentation, transfer authorised repositories, return company devices, and not retain unauthorised copies of company IP.",
      },
      {
        heading: "11. Employee Declaration",
        body: "I hereby acknowledge the organisation's rights concerning work products created during my employment, agree to protect company IP, will not misuse or distribute company-owned materials without authorisation, and will respect third-party IP and licensing requirements.",
      },
    ],
  },
  poshAcknowledged: {
    fieldName: "poshAcknowledged",
    version: "1.0",
    documentType: "Workplace Prevention & Redressal Policy",
    policyOwner: "Human Resources / Internal Committee",
    effectiveDate: "As approved by Management",
    title: "Prevention of Sexual Harassment (POSH) Policy",
    subtitle: "Gryphon Academy Private Limited • Mandatory – All Employees",
    sections: [
      {
        heading: "1. Policy Statement",
        body: "Gryphon Academy Private Limited is committed to providing a safe, respectful, inclusive and professional working environment. The organisation maintains a zero-tolerance approach towards sexual harassment in accordance with the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013.",
      },
      {
        heading: "2. Scope and Applicability",
        body: "Applies to all permanent, probationary, contractual, temporary employees, interns, trainees, and management, as well as workplace interactions with clients, vendors, consultants, partners and visitors—across offices, meetings, travel, events and digital communications.",
      },
      {
        heading: "3. Definition of Sexual Harassment",
        body: "Includes any unwelcome act or behaviour (directly or by implication) such as physical contact and advances, demand or request for sexual favours, sexually coloured remarks, showing pornography/sexually explicit material, or any other unwelcome physical, verbal or non-verbal conduct of a sexual nature.",
      },
      {
        heading: "4. Examples of Inappropriate Behaviour",
        body: "Unwelcome physical contact, inappropriate comments about body/appearance, repeated unwanted romantic advances, sending sexually suggestive messages/images/videos, sharing explicit content, sexual jokes/remarks, threatening employment consequences for sexual favours, or creating a hostile environment.",
      },
      {
        heading: "5. Responsibilities of Employees & Management",
        body: "Employees must maintain respectful behaviour, respect personal boundaries, avoid inappropriate conduct/digital harassment, cooperate with investigations, and maintain confidentiality. Management promotes a safe workplace, communicates the policy, supports awareness, and prevents retaliation.",
      },
      {
        heading: "6. Internal Committee (IC) & Complaint Procedure",
        body: "The organisation constitutes an Internal Committee (Presiding Officer, Employee Members, External Member, Official Complaint Contact published by HR). Any aggrieved woman may submit a written complaint to the IC with incident description, date/location, persons involved, and witnesses/evidence.",
      },
      {
        heading: "7. Inquiry, Confidentiality & Protection Against Retaliation",
        body: "The IC conducts an impartial inquiry following natural justice. All complaint details, identities and proceedings must be kept strictly confidential. No employee shall face intimidation, victimisation or retaliation for raising a genuine complaint or participating in an inquiry.",
      },
      {
        heading: "8. Employee Acknowledgement",
        body: "I hereby confirm that I have read and understood the POSH Policy, understand the organisation's commitment to preventing sexual harassment, am aware that complaints may be raised through the Internal Committee, agree to comply, and understand that this acknowledgement does not waive any rights available to me under applicable law.",
      },
    ],
  },
  leaveAttendancePolicy: {
    fieldName: "leaveAttendancePolicy",
    version: "1.0",
    documentType: "HR & Attendance Policy",
    policyOwner: "Human Resources Department",
    effectiveDate: "1 January 2026",
    title: "Employee Leave & Attendance Policy",
    subtitle: "Gryphon Academy Private Limited • Mandatory – All Employees",
    sections: [
      {
        heading: "1. Purpose",
        body: "Establishes the organisation's expectations regarding employee attendance, working hours, punctuality, leave eligibility, leave applications, attendance regularisation and related responsibilities.",
      },
      {
        heading: "2. Working Days and Office Timings",
        body: "Working Days: Monday to Saturday | Office Hours: 10:00 AM to 7:00 PM | Lunch Break: 1:30 PM to 2:15 PM | Tea Break: 4:45 PM to 5:00 PM | Weekly Off: Sunday and Fourth Saturday.",
      },
      {
        heading: "3. Attendance & Late Arrival Rules",
        body: "Employees must record attendance via the designated biometric/attendance system and avoid proxy attendance. Grace Window applies between 10:05:59 AM and 11:00:00 AM: 1st & 2nd late = Warning; 3rd late = Late marking with applicable absence treatment; 4th+ late = Half-day treatment. Arrival after 11:00 AM is treated under first-half absence rules.",
      },
      {
        heading: "4. Leave Entitlements",
        body: "Casual Leave (CL): 8 days/year (1 day per 45 days; max 2 consecutive days). Earned Leave (EL): 12 days/year (1 day/month; up to twice/year, max 12 days in one continuous block). Sick Leave (SL): 8 days/year (4 days on 1 Jan, 4 days on 1 Jun; medical certificate mandatory for >2 days).",
      },
      {
        heading: "5. Leave Application, LWP & Regularisation",
        body: "Submit leave requests through GA-HRMS and obtain manager approval before planned leave. Insufficient balance or unapproved absence may be treated as Leave Without Pay (LWP). Missing/incorrect punches must be regularised via HRMS subject to verification.",
      },
      {
        heading: "6. Employee Acknowledgement",
        body: "I hereby confirm that I have read and understood the Employee Leave & Attendance Policy, understand my leave entitlements, working hours and attendance requirements, and agree to record attendance accurately and request leave through the prescribed process.",
      },
    ],
  },
  itSecurityPolicy: {
    fieldName: "itSecurityPolicy",
    version: "1.0",
    documentType: "Information Technology & Security Policy",
    policyOwner: "IT Department",
    effectiveDate: "As approved by Management",
    title: "IT Acceptable Use & Information Security Policy",
    subtitle: "Gryphon Academy Private Limited • Mandatory – All Employees",
    sections: [
      {
        heading: "1. Purpose & Scope",
        body: "Defines acceptable use and minimum information security responsibilities for company-issued laptops/desktops, company email, HRMS, CRM, Microsoft 365, cloud services, networks, databases, software licences and permitted personal devices.",
      },
      {
        heading: "2. Company Email, Passwords & Authentication",
        body: "Use official email for business communication; never forward confidential info to personal email. Use strong unique passwords, enable MFA where required, never share passwords/OTP codes, lock workstations when unattended, and report suspicious logins.",
      },
      {
        heading: "3. Software Licensing & Data Protection",
        body: "Only authorised, licensed software may be installed. Do not use pirated/cracked software or disable security tools. Store official documents in authorised storage, do not share confidential files via public links, and follow data retention rules.",
      },
      {
        heading: "4. Internet, Device Security & Remote Work",
        body: "Use company internet for official work. Keep devices physically secure, install approved updates, avoid unknown USBs, and return devices upon separation. When working remotely, use authorised access methods and avoid unsecured public networks.",
      },
      {
        heading: "5. Artificial Intelligence and External Tools",
        body: "Do not upload or disclose confidential company documents, student/customer personal info, employee HR records, source code, credentials or internal financials into external AI tools or third-party platforms unless explicitly approved.",
      },
      {
        heading: "6. Security Incident Reporting & Compliance",
        body: "Immediately report phishing, unauthorised access, lost/stolen devices, malware or accidental data disclosure to IT. The organisation may implement legitimate security monitoring in accordance with privacy laws. Violations may result in disciplinary or legal action.",
      },
      {
        heading: "7. Employee Acknowledgement",
        body: "I hereby confirm that I have read and understood the IT Acceptable Use & Information Security Policy, agree to use IT resources responsibly, protect passwords and company/customer data, and report suspected security incidents immediately.",
      },
    ],
  },
  employeeHandbook: {
    fieldName: "employeeHandbook",
    version: "1.0",
    documentType: "Employee Handbook & General Employment Guidelines",
    policyOwner: "Human Resources Department",
    effectiveDate: "As approved by Management",
    title: "Employee Handbook & General Company Policies",
    subtitle: "Gryphon Academy Private Limited • Mandatory – All Employees",
    sections: [
      {
        heading: "1. Introduction & Employment Information",
        body: "Welcome to Gryphon Academy Private Limited. This Handbook provides an overview of workplace expectations, employment practices and responsibilities, to be read with your appointment letter and company policies. Employees must provide accurate personal, educational, employment, identity and bank details and notify HR of changes.",
      },
      {
        heading: "2. Probation, Roles & Performance Management",
        body: "Probation performance, conduct, attendance and role suitability are reviewed before confirmation. Employees are expected to meet timelines, maintain quality, and participate in KRA/KPI performance reviews and training initiatives.",
      },
      {
        heading: "3. Working Hours, Leave, Behaviour & Official Channels",
        body: "Comply with assigned schedules, leave procedures, respectful workplace behaviour, and official communication channels. Protect company property and report any loss or damage.",
      },
      {
        heading: "4. Employee Data, Outside Employment & Safety",
        body: "Employee data is processed for legitimate HR, payroll, compliance and security purposes. Outside employment or consulting that conflicts with company duties must be disclosed and approved. Follow workplace safety instructions and report hazards.",
      },
      {
        heading: "5. Grievance, Resignation & Policy Amendments",
        body: "Employees may approach their manager or HR for workplace/payroll/leave concerns. Upon resignation, complete handover, asset return and clearance formalities. The Company may update policies with notice. In case of conflict, applicable law and your employment agreement prevail.",
      },
      {
        heading: "6. Employee Acknowledgement",
        body: "I hereby confirm that I have received and reviewed the Employee Handbook & General Company Policies, understand workplace expectations and procedures, agree to comply, and understand that this handbook does not independently replace my appointment letter or employment agreement.",
      },
    ],
  },
};

export const COMPANY_POLICIES_LIST: PolicyContent[] = [
  POLICY_CONTENTS.codeOfConduct,
  POLICY_CONTENTS.ndaAccepted,
  POLICY_CONTENTS.ipAgreement,
  POLICY_CONTENTS.poshAcknowledged,
  POLICY_CONTENTS.leaveAttendancePolicy,
  POLICY_CONTENTS.itSecurityPolicy,
  POLICY_CONTENTS.employeeHandbook,
];

export const EMPLOYEE_DECLARATIONS_LIST: Array<{
  fieldName: string;
  title: string;
  actionLabel: "Confirm" | "Accept";
}> = [
  {
    fieldName: "declAccuracyInfo",
    title: "Declaration of Accuracy of Personal & Employment Information",
    actionLabel: "Confirm",
  },
  {
    fieldName: "declAuthenticDocs",
    title: "Declaration of Authenticity of Submitted Documents",
    actionLabel: "Confirm",
  },
  {
    fieldName: "declConflictOfInterest",
    title: "Conflict of Interest & Outside Employment Declaration",
    actionLabel: "Confirm",
  },
  {
    fieldName: "declDataProcessing",
    title: "Consent to Employee Data Processing & Storage",
    actionLabel: "Accept",
  },
];

export function matchPolicyForField(fieldName: string, fieldLabel: string): PolicyContent | null {
  const key = fieldName.toLowerCase();
  const label = fieldLabel.toLowerCase();
  if (key.includes("conduct") || label.includes("conduct")) return POLICY_CONTENTS.codeOfConduct;
  if (key.includes("nda") || key.includes("disclosure") || label.includes("non-disclosure")) {
    return POLICY_CONTENTS.ndaAccepted;
  }
  if (key.includes("ip") || label.includes("intellectual property")) {
    return POLICY_CONTENTS.ipAgreement;
  }
  if (key.includes("posh") || label.includes("posh") || label.includes("sexual harassment")) {
    return POLICY_CONTENTS.poshAcknowledged;
  }
  if (key.includes("leave") || label.includes("leave & attendance")) {
    return POLICY_CONTENTS.leaveAttendancePolicy;
  }
  if (key.includes("itsecurity") || label.includes("acceptable use")) {
    return POLICY_CONTENTS.itSecurityPolicy;
  }
  if (key.includes("handbook") || label.includes("handbook")) {
    return POLICY_CONTENTS.employeeHandbook;
  }
  return null;
}

interface PolicyReaderModalProps {
  policy: PolicyContent | null;
  onClose: () => void;
  onAccept: () => void;
}

export function PolicyReaderModal({ policy, onClose, onAccept }: PolicyReaderModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);

  useEffect(() => {
    setHasScrolledToBottom(false);
    const timer = setTimeout(() => {
      const el = scrollRef.current;
      if (el && el.scrollHeight <= el.clientHeight + 16) {
        setHasScrolledToBottom(true);
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [policy]);

  if (!policy) return null;

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 16) {
      setHasScrolledToBottom(true);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gray-950 text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-950">{policy.title}</h3>
              <p className="text-[11px] text-gray-500">{policy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 hover:text-gray-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-2.5 bg-gray-100/70 border-b border-gray-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px]">
          <div>
            <span className="text-gray-500 block">Document Type</span>
            <span className="font-semibold text-gray-900">{policy.documentType}</span>
          </div>
          <div>
            <span className="text-gray-500 block">Policy Owner</span>
            <span className="font-semibold text-gray-900">{policy.policyOwner}</span>
          </div>
          <div>
            <span className="text-gray-500 block">Effective Date</span>
            <span className="font-semibold text-gray-900">{policy.effectiveDate}</span>
          </div>
          <div>
            <span className="text-gray-500 block">Version</span>
            <span className="font-semibold text-gray-900">v{policy.version}</span>
          </div>
        </div>

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs leading-relaxed text-gray-700"
        >
          {policy.sections.map((sec) => (
            <div key={sec.heading} className="space-y-1">
              <h4 className="font-bold text-gray-950 text-xs">{sec.heading}</h4>
              <p className="text-gray-600">{sec.body}</p>
            </div>
          ))}
          <div className="pt-3 border-t border-gray-100 text-[11px] text-gray-500 italic">
            End of document — Gryphon Academy Private Limited (Version {policy.version})
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-gray-200 bg-gray-50 flex items-center justify-between gap-3">
          {!hasScrolledToBottom ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
              <ArrowDown className="w-3.5 h-3.5 animate-bounce" />
              Please scroll to the bottom to enable acceptance
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              You have reached the end of the policy
            </span>
          )}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-gray-600 hover:bg-gray-200"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!hasScrolledToBottom}
              onClick={onAccept}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                hasScrolledToBottom
                  ? "bg-gray-950 text-white hover:bg-gray-800 cursor-pointer"
                  : "bg-gray-200 text-gray-400 cursor-not-allowed"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              I Have Read &amp; Accept
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
