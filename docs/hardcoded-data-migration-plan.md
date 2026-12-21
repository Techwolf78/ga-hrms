# Deep Hardcoded Data Audit & CRUD Migration Plan

> **Status (Updated 21 Dec 2026):** Phases **1–5 ✅ Complete** · **Phase 6 ⏳ Pending (saved for last)**  
> Both `ga-hrms` (`cf97c94`) and `ga-hrms-backend` (`867996f`) pass `npx tsc --noEmit` with **0 errors** and are pushed to `main`.

| Phase | Scope | Status |
| :--- | :--- | :---: |
| **Phase 1** | Security, auth hygiene, fake KPIs/branch counts, `EMP-100x` fallbacks, API client cleanup | ✅ Done |
| **Phase 2** | Dynamic company branding (`GET /api/public/branding`, `usePublicBranding`) | ✅ Done |
| **Phase 3** | Designations CRUD, `MasterOption` CRUD + `useMasterOptions`, live RBAC matrix (`UsersRolesPage.tsx`) | ✅ Done |
| **Phase 4** | Dynamic year/FY/month pickers, `SettingsPage` sync, DB policy schema (`CompanySettings`, `Shift`, `LeaveType`, `AttendancePeriod`) | ✅ Done |
| **Phase 5** | Backend APIs & wiring for `AttendancePeriod` lock, `Assets`, `Recruitment`, and `Notifications` read | ✅ Done |
| **Phase 6** | Dynamic policies (`PolicyReaderModal.tsx`), letter/email templates, `SelfAssessmentForm.tsx` questions | ⏳ Saved for last |

---

A full read-only scan of **`src/` (~115 files)** found **6 major categories** of hardcoded data, static policies, fake KPIs, and `localStorage`-only features.

---

## Executive Summary — Highest-Risk Issues

| Severity | Area | Examples Found |
| :--- | :--- | :--- |
| **P0 — Security & Compliance** | Auth, PII & Legal Consent | `DEMO_USERS` with real-looking `@gryphonacademy.co.in` emails (`authContext.tsx:23-83`), visible `pw: Password@123` (`LoginPage.tsx:30,209`), auth bypass on `LandingPage.tsx:261-442`, consent checkbox defaulting to `true` with signature `"Ramesh Anand Patil"` (`ConsolidatedReviewSection.tsx:25-27`), hardcoded `"EMP-1001/1002/1003/1004"` / `employees[0\|2\|3]` fallbacks leaking other employees' data. |
| **P0 — Fake / Inaccurate Numbers** | KPIs & Counts | `"across all 4 branches"` (`LeaveOverviewPage.tsx:208`, `PayslipsPage.tsx:744`, `AssetsPage.tsx:263,1043`), fake payroll KPIs `4850000 / 345000 / 4505000 / 32 / "100% On-time"` (`PayrollDashboardPage.tsx:178-207`), `"94.2%"` On-Time Rate (`ReportsPage.tsx:290`), `"100% Compliant"` (`ReportsPage.tsx:473`), `"100%"` audit coverage (`AuditLogsPage.tsx:96-98`), `14 - approvedLeaveCount` (`DashboardPage.tsx:194`). |
| **P1 — LocalStorage-Only / Fake CRUD** | Zero Backend Persistence | **Recruitment/ATS** (`hrmsContext.tsx:2084-2122`), **Assets** (`hrmsContext.tsx:2125-2176`), **Payroll Run** (`hrmsContext.tsx:1873-1979`), **Geo-Selfie punch records** (`hrmsContext.tsx:1803-1869`), **Documents upload/download** (`DocumentsPage.tsx:154-171`), **IT tickets & requisitions** (`AssetsPage.tsx:209-223`), **Form 16 download** (`PayslipsPage.tsx:503`), **Attendance period lock** (`AttendancePolicySettingsView.tsx:13-31`), **Notifications read/mark-all**, **Audit log POST** (fake IP `'192.168.1.104'`). |
| **P1 — Conflicting Hardcoded Formulas** | Payroll & Statutory Math | HRA is `30%` in `CtcCalculatorModal.tsx` & `SalaryStructurePage.tsx`, but **`25%`** in `utils.ts` & `EmployeeProfilePage.tsx` & `PayslipModal.tsx`. Grace period defaults to `15m` in `ShiftsPage.tsx` & `SettingsPage.tsx`, but **`5m`** in `GeoSelfieAttendanceView.tsx` & `hrmsContext.tsx`. |
| **P2 — Hardcoded Org / Brand / Policies** | Multi-Tenant / Rebrand Risk | `"Gryphon Academy Pvt. Ltd."`, `"FLOU"`, `"GA Enterprise"`, `"Pune HQ"`, `"Baner"`, `"Olympia Business House"`, `"411045"`, `"MAHARASHTRA"`, `"Hinjawadi"`, `"Bengaluru Tech Park, Mumbai, and Delhi"`, `"/brand/gryphon-logo.png"`, `7` full hardcoded legal policies (`PolicyReaderModal.tsx`), hardcoded `2026`/`2027` policy rules. |
| **P2 — Static Master Lists & Dropdowns** | Inconsistent Enums | Salutations (`4` options in `AddEmployeeModal` vs `7` in `EmployeeProfilePage`), document categories (`PAYROLL` missing in `DocumentsPage`), employment types mixed with work modes (`RecruitmentPage`), hardcoded asset categories/catalog, leave types (`CL`/`EL`/`SL`), appraisal rating scales & 21 self-assessment questions. |

---

## Phased Migration Plan

```mermaid
flowchart LR
    P1["Phase 1: Security, Auth & Fake Data Cleanup"] --> P2["Phase 2: Org Branding & Dynamic Company Profile"]
    P2 --> P3["Phase 3: Master Configs & Dropdowns CRUD"]
    P3 --> P4["Phase 4: Policy Engines (Leave, Attendance, Payroll)"]
    P4 --> P5["Phase 5: Complete Missing Backend CRUD Modules"]
    P5 --> P6["Phase 6: Dynamic Templates, Policies & Reports"]
```

### Phase 1 — Security, Auth Hygiene & Removing Fake Data Fallbacks *(Immediate, Frontend-Only)*
Goal: Zero impersonation bugs, zero hardcoded credentials, zero fake KPIs or PII fallbacks.
1. **Remove hardcoded employee/ID fallbacks** (`"EMP-1001"`, `"EMP-1002"`, `"EMP-1003"`, `"EMP-1004"`, `"EMP-1033"`, `"EMP-SELF"`, `"lt-cl"`, `employees[0|2|3]`, `shifts[0]`) across:
   - `Sidebar.tsx`, `Topbar.tsx`, `AttendanceCorrectionModal.tsx`, `AttendancePage.tsx`, `RegularizationPage.tsx`, `ShiftsPage.tsx`, `EmployeeAttendanceView.tsx`, `GeoSelfieAttendanceView.tsx`, `ManagerAttendanceView.tsx`, `ApplyLeaveModal.tsx`, `LeaveOverviewPage.tsx`, `LeaveRequestsPage.tsx`, `DepartmentsPage.tsx`, `DocumentsPage.tsx`, `EmployeeProfilePage.tsx`, `EmployeesPage.tsx`, `PayslipsPage.tsx`, `AssetsPage.tsx`, `ManagerReviewPage.tsx`, `SelfAssessmentPage.tsx`.
2. **Secure Auth & Public Entry**:
   - Remove/DEV-gate `DEMO_USERS` / `DEMO_PERSONAS` in `authContext.tsx` and `DEFAULT_USER` in `storageInit.ts`.
   - Remove default email/password & visible `pw: Password@123` badge on `LoginPage.tsx`.
   - Change `LandingPage.tsx` cards to route to `/login` instead of calling `handleLaunchRole("EMPLOYEE")`.
3. **Fix Compliance & PII Fallbacks**:
   - `ConsolidatedReviewSection.tsx`: default `agreed` to `false`, remove `"Ramesh Anand Patil"` signature fallback.
   - `EmployeeProfilePage.tsx`: remove fake masked PAN/UAN, fake Baner Road home address, `"O+"` fallback, and fake skill pills.
   - `PayslipsPage.tsx`: remove fake `"HDFC Bank"`, `"987654321012"`, `"HDFC0001234"`, `"ABCDE1234F"`, `"101234567890"`.
4. **Fix Fake KPIs & Hardcoded Branch Counts**:
   - Replace `"4 branches"` with `branches.length` in `LeaveOverviewPage.tsx`, `PayslipsPage.tsx`, `AssetsPage.tsx`.
   - Replace hardcoded list in `ReportsPage.tsx:198` (`"Pune HQ, Bengaluru Tech Park..."`) with `branches.map(b => b.name)`.
   - Remove fake defaults (`4850000`, `345000`, `4505000`, `32`, `"94.2%"`, `"100% Compliant"`, `"100%"`, `"8.5"`, `14 - approvedLeaveCount`) and render real computed values (or `0` / `"—"`).
5. **Fix Duplicate/Broken API Client Code**:
   - Delete duplicate `src/lib/api.ts`; standardize on `apiClient.ts` (and share base URL constant with `useRealtimeSync.ts` & `AttendancePage.tsx`).
   - Fix double `/api/api/...` bug in `useAttendanceQuery.ts` & `useLeavesQuery.ts`.

---

### Phase 2 — Dynamic Company Branding, Labels & Public Org Metadata
Goal: Zero hardcoded company names (`Gryphon`, `FLOU`, `GA Enterprise`, `Pune`, `Baner`, `Olympia`, `411045`, `MAHARASHTRA`, `gryphonacademy.co.in`).
- **Backend addition**:
  - `GET /public/branding` (unauthenticated) returning `{ name, legalName, shortName, logoUrl, emblemUrl, address, city, state, postalCode, emailDomain, supportEmail, productName, currency, locale, timezone }`.
  - Extend `Company` / `CompanySettings` schema with: `legalName`, `shortName`, `brandName`, `logoUrl`, `itSupportEmail`, `hrSenderName`, `employeeCodePrefix`, `candidateCodePrefix`, `currency`, `locale`, `timezone`, `fiscalYearStartMonth`, `pfEstablishmentCode`, `esicCode`, `payslipFooterText`, `epfoPortalUrl`, `mapProvider`, `maxAttachmentSizeMb`, `allowedAttachmentTypes`, `passwordPolicy`.
- **Frontend updates**:
  - Hydrate `GaHrmsLogo`, `LandingPage`, `LoginPage`, `OnboardingInvitePage`, `PublicOfferPage`, `MoreAppsLauncher`, `Sidebar`, `PayslipModal`, `PayslipsPage`, `ReportsPage`, `AssetsPage`, `SelfAssessmentForm`, `SelfOnboardingPage`, `AddEmployeeModal`, `OrganizationPage` from `company` / public branding config.
  - Replace all hardcoded `"en-IN"` / `₹` / `IST` / CSV prefixes (`GA_HRMS_*`) with shared org formatting helpers using `company.currency`, `company.locale`, `company.timezone`, and `company.shortName`.

---

### Phase 3 — Dynamic Master Data & Dropdown CRUD
Goal: Every dropdown, status, category, and option list comes from a single backend-backed CRUD source (editable in Admin Settings).
- **New/Completed Master APIs & UI**:
  - **Designations CRUD** (`POST/PATCH/DELETE /organization/designations` + Add/Edit/Delete UI in `DesignationsPage.tsx`).
  - **Departments & Branches**: switch `hrmsContext.tsx` from optimistic `localStorage`-first with `.catch(() => {})` to API-first with real error handling/rollback; add `latitude`, `longitude`, `geofenceRadiusMeters`, `timezone`, `isPrimary`, `type` to `Branch`.
  - **Master Options / Lookup Catalog** (`/organization/master-options`): `salutations`, `genders`, `bloodGroups`, `maritalStatuses`, `relationships`, `banks`, `employmentTypes`, `employmentStatuses`, `workModes`, `documentCategories`, `assetCategories`, `assetCatalogItems`, `ticketCategories`, `ticketPrioritySlas`.
  - **RBAC Roles & Permissions CRUD** (`/admin/roles`, `/admin/permissions`) replacing static `permissionsMatrix` in `UsersRolesPage.tsx` and `rolesList` in `Topbar.tsx`.
  - **Tenant Modules / Feature Flags** replacing hardcoded `appModules` in `MoreAppsLauncher.tsx`.

---

### Phase 4 — Configurable Policy Engines (Eliminating Hardcoded Rules & Dates)
Goal: Zero hardcoded `"2026"`/`"2027"` policy rules, tax slabs, PF/ESI caps, probation days, or shift rules in UI code.
1. **Leave Policy & Leave Types (`POST/PATCH/DELETE /leaves/types`)**:
   - Move onto `LeaveType` DB fields: `allowDuringProbation`, `maxConsecutiveDays`, `maxInstancesPerYear`, `maxDaysPerInstance`, `requiresDocumentAfterDays`, `accrualRuleText`, `carryForwardMax`, `postJuneCarryForwardMax`, `isAccumulated`, `isPaid`, `showInSummary`, `payrollCode`.
   - Remove hardcoded `CL/EL/SL` checks & `"2027 Leave Policy"` presets (`ApplyLeaveModal.tsx`, `AdminLeaveDashboard.tsx`, `LeavePoliciesPage.tsx`, `holidayUtils.ts`).
   - Replace hardcoded `2025/2026/2027` year pickers (`HolidaysPage.tsx`, `LeaveOverviewPage.tsx`, `PayrollRunPage.tsx`, `PayslipsPage.tsx`) with dynamic years/periods derived from DB + `CompanySettings.fiscalYearStartMonth`.
2. **Attendance, Shift & Geofence Policy**:
   - Move `lateMarkAllowedTill`, `daySchedules`, `graceMinutes`, `halfDayThreshold`, `workDays` onto **individual `Shift` records** (stop overwriting global `settings` in `ShiftsPage.tsx:635`).
   - Add `ShiftTemplate` presets (remove hardcoded `"Load Default Template"`).
   - Add `excessiveLateThresholdMinutes` & `latePenaltyRules` to `AttendancePolicy`.
   - Add real `Branch` geofence validation (`latitude`, `longitude`, `geofenceRadiusMeters`) in `GeoSelfieAttendanceView.tsx` (and replace `"UI Preview Mode"`).
   - Persist monthly **Attendance Period Lock** via backend API instead of `useState(false)` (`AttendancePolicySettingsView.tsx`).
   - Fix `SettingsPage.tsx` so form state re-syncs via `useEffect` when `settings` loads from API.
3. **Payroll & Statutory Config Engine (`/payroll/statutory-config`)**:
   - Create versioned DB config for `basicPercent`, `hraPercent`, `specialAllowancePercent`, `epfWageCeiling`, `epfEmployeeRate`, `epsEmployerRate`, `epsMonthlyCap`, `esicWageCeiling`, `esicEmployeeRate`, `esicEmployerRate`, `statePtSlabs[]`, `minBasicPercent`, `taxRegimes[]` (FY slabs, standard deduction, 87A rebate, cess), and `salaryComponents[]`.
   - Unify `utils.ts`, `CtcCalculatorModal.tsx`, `SalaryStructurePage.tsx`, `EmployeeProfilePage.tsx`, `PayslipModal.tsx`, and `ReportsPage.tsx` to read from this **single backend calculation engine** (fixes the 25% vs 30% HRA mismatch).

---

### Phase 5 — Migrate All `localStorage`-Only & Fake-Action Modules to Real API CRUD
| Module | Current State | Required Backend API & UI Fix |
| :--- | :--- | :--- |
| **Recruitment / ATS** | 100% `localStorage` | `GET/POST/PATCH/DELETE /recruitment/jobs`, `/recruitment/candidates`, configurable `pipelineStages` & `referralProgram` (`title`, `bonusAmount`, `payoutAfterDays`). |
| **Assets & IT Helpdesk** | 100% `localStorage` + fake toasts | `GET/POST/PATCH/DELETE /assets`, `/assets/:id/allocate`, `/assets/:id/return`, `/assets/tickets`, `/assets/requisitions`. |
| **Payroll Run & Holds** | `localStorage`/`sessionStorage` + hardcoded `2026-11` | `POST /payroll/runs` (use server response only, remove hardcoded `transactionRef`/`processedDate`), `/payroll/holds` draft batch, `GET /payroll/form16/:empId/:fy`. |
| **Documents** | Metadata-only upload + fake toast download | Reuse real R2/multipart upload from `EmployeeProfilePage` in `DocumentsPage.tsx`; add signed download URLs & `DELETE /employees/documents/:id`. |
| **Geo-Selfie Punch** | Uploads photo only; punch stored locally | Call `POST /attendance/punch` with GPS coords, accuracy, address, `workMode`, `photoUrl`. |
| **Regularization Snapshots** | `localStorage` map | Store `originalFirstIn/LastOut/Status` directly on DB regularization record. |
| **Notifications & Audit Logs** | Read-only API; mutations/writes local | `PATCH /system/notifications/:id/read`, `POST /system/notifications/read-all`; server-side audit logging with real IP (remove fake `192.168.1.104`). |
| **Probation & Company Policies** | Hardcoded 90d / +30d / 14 docs | Compute from `orgPolicy.probationDays`, `probationExtensionDays`, and `onboardingConfig.sections`. |

---

### Phase 6 — Dynamic Policies, Letter/Email Templates & Appraisal Forms
1. **Company Policies & Declarations CRUD (`/policies`)**:
   - Migrate all 7 hardcoded policies & 4 declarations from `PolicyReaderModal.tsx` into editable DB records with `title`, `version`, `effectiveDate`, `contentMarkdown` (supporting template variables like `{{company.legalName}}`, `{{shift.startTime}}`, `{{leave.CL.annualQuota}}`).
   - Fix hardcoded `"all 7 company policies"` copy in `SelfOnboardingPage.tsx` (and remove duplicate JSX branches).
2. **Email & Letter Templates CRUD (`/templates`)**:
   - Move invite/credentials email (`AddEmployeeModal.tsx:384-404`), offer letter, and probation letter templates into editable DB templates.
   - Audit backend offer/probation letter generators once `ga-hrms-backend` is accessible.
3. **Appraisal & Self-Assessment Templates**:
   - Move `RATING_SCALE_LABELS`, `Q2_SCALE`, `SATISFACTION_SCALE`, `IMPROVEMENT_OPTIONS`, `CAREER_OPTIONS`, 21 hardcoded self-assessment questions (`SelfAssessmentForm.tsx`), and increment policy matrix into DB-backed `RatingScale` & `SelfAssessmentTemplate` CRUD.
   - Replace hardcoded Microsoft Teams deep link with configurable meeting provider.
4. **Search & Reports**:
   - Replace hardcoded `"94.2%"` / `"100% Compliant"` / `.slice(0, 5)` with backend-aggregated metrics & pagination.
   - Sync `searchService.ts` quick actions & page catalog with RBAC/module config.

---

## Summary of Files by Area (Quick Index)
- **Core / Admin / Auth / Public / Dashboard**: `api.ts`, `apiClient.ts`, `authContext.tsx`, `storageInit.ts`, `storage.ts`, `hrmsContext.tsx`, `utils.ts`, `holidayUtils.ts`, `attendanceExcelExport.ts`, `appraisalEngine.ts`, `useAttendanceQuery.ts`, `useLeavesQuery.ts`, `useRealtimeSync.ts`, `Sidebar.tsx`, `Topbar.tsx`, `MoreAppsLauncher.tsx`, `GaHrmsLogo.tsx`, `ChangePasswordModal.tsx`, `GlobalSearchModal.tsx`, `searchService.ts`, `ConsolidatedReviewSection.tsx`, `DossierReviewDrawer.tsx`, `PolicyReaderModal.tsx`, `AuditLogsPage.tsx`, `NotificationsPage.tsx`, `UsersRolesPage.tsx`, `OnboardingSetupPage.tsx`, `SettingsPage.tsx`, `LoginPage.tsx`, `OnboardingInvitePage.tsx`, `LandingPage.tsx`, `PublicOfferPage.tsx`, `DashboardPage.tsx`
- **People & Recruitment**: `TestEmailModal.tsx`, `AddEmployeeModal.tsx`, `CtcCalculatorModal.tsx`, `DepartmentsPage.tsx`, `DesignationsPage.tsx`, `DocumentsPage.tsx`, `EmployeeProfilePage.tsx`, `EmployeesPage.tsx`, `OrganizationPage.tsx`, `ProbationLetterModal.tsx`, `SelfOnboardingPage.tsx`, `SendOfferLetterModal.tsx`, `RecruitmentPage.tsx`
- **Time & Leave**: `AttendanceCorrectionModal.tsx`, `AttendancePage.tsx`, `HolidaysPage.tsx`, `RegularizationPage.tsx`, `ShiftsPage.tsx`, `AdminAttendanceView.tsx`, `ApprovalDetailsModal.tsx`, `AttendanceCalendarView.tsx`, `AttendancePolicySettingsView.tsx`, `AttendanceRegisterTable.tsx`, `EmployeeAttendanceView.tsx`, `EmployeeMonthlyDrawer.tsx`, `GeoSelfieAttendanceView.tsx`, `ImportAttendanceLogsModal.tsx`, `ManagerAttendanceView.tsx`, `AdminLeaveDashboard.tsx`, `ApplyLeaveModal.tsx`, `LeaveOverviewPage.tsx`, `LeavePoliciesPage.tsx`, `LeaveRequestsPage.tsx`
- **Payroll, Performance, Assets & Reports**: `AttendanceCorrectionPage.tsx`, `PayrollDashboardPage.tsx`, `PayrollHistoryPage.tsx`, `PayrollRunPage.tsx`, `PayslipModal.tsx`, `PayslipsPage.tsx`, `SalaryStructurePage.tsx`, `AppraisalModuleView.tsx`, `KraAssignmentModal.tsx`, `KraTemplatesTab.tsx`, `ManagerReviewPage.tsx`, `PerformancePage.tsx`, `SelfAssessmentForm.tsx`, `SelfAssessmentPage.tsx`, `AssetsPage.tsx`, `ReportsPage.tsx`
