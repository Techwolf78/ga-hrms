# GA-HRMS — Developer Handover Plan

> **Last Updated:** 21 Dec 2026  
> **Repos:** `ga-hrms` (frontend) & `ga-hrms-backend` (backend)  
> **Build Status:** `npx tsc --noEmit` passes with **0 errors** on both repos; `ga-hrms-api` live & synced with PostgreSQL.

---

## 1. Completed Work Summary

### A. Hardcoded Data Migration — Phase 1 (Security, Auth & Fake Data) ✅
- **Dynamic branch counts & fake KPIs removed:**
  - `src/components/layout/Sidebar.tsx` — `"Pune HQ (4 Branches)"` → live `branches.length`; `"Gryphon Technologies"` → `"Organization"`; pending badge counts strictly filter by `user.employeeId`.
  - `src/pages/leave/LeaveOverviewPage.tsx` — live `branches.length`; removed `EMP-1003`/`EMP-1004`/`employees[2|3]` fallbacks.
  - `src/pages/leave/LeaveRequestsPage.tsx` — removed `EMP-1003`/`EMP-1004`/`employees[2|3]` fallbacks.
  - `src/pages/assets/AssetsPage.tsx` — live `branches.length`; removed `EMP-1003`/`EMP-1004`/`employees[2|3]` fallbacks.
  - `src/pages/payroll/PayslipsPage.tsx` — live `branches.length`; removed fake `"HDFC Bank"`, `"987654321012"`, `"HDFC0001234"`, `"ABCDE1234F"`, `"101234567890"`; removed `EMP-1002/1003/1004` fallbacks.
  - `src/pages/payroll/PayrollDashboardPage.tsx` — removed fake KPI fallbacks (`4850000`, `345000`, `4505000`, `32`, `"100% On-time"`, `"32/32 Active"`).
  - `src/pages/reports/ReportsPage.tsx` — live branch names list; removed fake `"94.2%"` and `"100% Compliant"` metrics.
  - `src/pages/admin/AuditLogsPage.tsx` — replaced fake `"100%"` coverage with live active module count.
- **Compliance & Auth hygiene:**
  - `src/components/onboarding/ConsolidatedReviewSection.tsx` — consent checkbox defaults to `false`; removed `"Ramesh Anand Patil"` signature fallback.
  - `src/pages/auth/LoginPage.tsx` — removed default hardcoded email/password; gated Quick Demo Account switcher (`pw: Password@123`) behind `import.meta.env.DEV`; generalized placeholder to `name@company.com`.
  - `src/pages/people/EmployeeProfilePage.tsx` — removed fake `"Flat 402, Green Meadows, Baner Road"` / `"Pune, Maharashtra - 411045"` address fallbacks.
- **API client cleanup:**
  - `src/hooks/useAttendanceQuery.ts` & `src/hooks/useLeavesQuery.ts` — fixed double `/api/api/...` prefix and redundant `.data` unwrap.
  - `src/pages/leave/LeavePoliciesPage.tsx` — switched import from duplicate `src/lib/api` to `src/lib/apiClient` (`src/lib/api.ts` is now unused and safe to delete).

### B. Hardcoded Data Migration — Phase 2 (Dynamic Branding & Public Metadata) ✅
- **Backend:**
  - Created `ga-hrms-backend/src/modules/organization/publicBranding.routes.ts` (`GET /api/public/branding`) reading `Company` & `Branch` from PostgreSQL.
  - Mounted `/api/public/branding` in `ga-hrms-backend/src/app.ts`.
- **Frontend:**
  - Created `src/hooks/usePublicBranding.ts` (cached fetch from `/public/branding`).
  - Wired dynamic branding into `LoginPage.tsx`, `LandingPage.tsx`, `PublicOfferPage.tsx`.
  - Updated `PayslipModal.tsx` to use `company.logo` and dynamic `branch.state` (removed hardcoded `"MAHARASHTRA"`).
  - Removed hardcoded `"Gryphon Academy Pvt. Ltd."` from `SelfAssessmentForm.tsx`.

### C. Email Setup (Dual Support: Resend Now → Office 365 SMTP on Airtel Cloud) ✅
- **Backend (`ga-hrms-backend/src/utils/email.ts`):**
  - Supports **Resend HTTPS API** when `SMTP_HOST=smtp.resend.com` and `SMTP_PASS` starts with `re_` *(used right now on Render free tier because Render blocks outbound port `587`)*.
  - Automatically switches to **Office 365 SMTP** (`smtp.office365.com:587`) when those env vars are changed *(tested live with `hrmsadmin@gryphonacademy.co.in` — returned HTTP 200 and appeared directly in Outlook's **Sent Items** tab at ₹0 extra/month!)*.
  - Removed unused Outlook OAuth call from `deliverEmail()`.
  - Also added optional `attachments` support to `ga-hrms-backend/src/utils/outlookClient.ts`.
- **Frontend:**
  - Removed `OutlookIntegrationCard` from `src/pages/admin/SettingsPage.tsx`.
- **Env Action Needed:**
  - Both `ga-hrms-backend/.env` and `ga-hrms-backend/ga-hrms-backend.env` were reverted to `smtp.resend.com` / `resend` with placeholder `SMTP_PASS=<paste-your-re_...-resend-api-key>`. **Paste the real `re_...` Resend API key** into `SMTP_PASS` before running/deploying.

### D. Infrastructure & Deployment Documentation ✅
- Saved complete Airtel Cloud deployment plan to **`docs/airtel-cloud-deployment-plan.md`** (cell `hrms` inside existing `gryphon` account, `South-AZ1`, separate from `rxone`).
- **Estimated cost (incl. 18% GST, ₹0 setup fee, Office 365 SMTP at ₹0/mo):**
  - **Airtel `hrms` cell:** ~₹3,100/mo excl. GST → **~₹3,658/mo (~₹43,896/yr) incl. GST** *(using live `gryphon` CostLens commit rate)*.
  - **AWS Lightsail 4 GB benchmark:** ~₹2,367/mo excl. GST → **~₹2,793/mo (~₹33,517/yr) incl. GST** *(incl. AWS SES)*.

### E. Phase 3 — Master Data, Designations & Live RBAC ✅
- **Designations CRUD:** Full Add/Edit/Delete UI in `src/pages/people/DesignationsPage.tsx`.
- **Master Options CRUD:** Backend `/organization/master-options` + `MasterOption` Prisma model + frontend `src/hooks/useMasterOptions.ts`.
- **Live RBAC Matrix:** `src/pages/admin/UsersRolesPage.tsx` now fetches live `GET /system/roles` and `GET /system/permissions`.

### F. Phase 4 — Configurable Policy Engines ✅
- **Frontend dynamic pickers & sync:**
  - `src/pages/time/HolidaysPage.tsx` — dynamic current-year range.
  - `src/pages/time/components/EmployeeAttendanceView.tsx` — removed stale `"October 2026"` label.
  - `src/pages/time/components/AttendanceCalendarView.tsx` — live `workingDaysCount` & `"0.0"` avg fallback.
  - `src/pages/admin/SettingsPage.tsx` — `useEffect` sync when `settings` hydrates from API.
  - `src/pages/leave/LeaveOverviewPage.tsx` — dynamic FY label & current year badge.
  - `src/pages/leave/LeavePoliciesPage.tsx` — removed hardcoded `"for GA Enterprise."`.
  - `src/pages/payroll/PayrollRunPage.tsx` — dynamic 6-month picker & `{selectedMonth}` confirmation.
  - `src/pages/payroll/PayslipsPage.tsx` — dynamic month dropdowns from `payroll`.
- **Backend schema (`prisma/schema.prisma`, pushed to PostgreSQL):**
  - `CompanySettings`: `probationPeriodDays`, `fiscalYearStartMonth`, `timezone`, `locale`, `currency`.
  - `Shift`: `lateMarkAllowedTill`, `daySchedules`.
  - `LeaveType`: `allowDuringProbation`, `maxConsecutiveDays`, `maxInstancesPerYear`, `maxDaysPerInstance`, `requiresDocumentAfterDays`, `accrualRuleText`.
  - New `AttendancePeriod` model for DB-backed monthly attendance locks.

### G. Phase 5 — `localStorage`-Only Modules → Backend APIs ✅
- **Backend (`ga-hrms-backend`):**
  - `src/modules/attendance/attendancePeriods.routes.ts` — `GET /api/attendance/periods`, `POST /api/attendance/periods/:month/lock`.
  - `src/modules/assets/assets.routes.ts` — `GET/POST/DELETE /api/assets`, `POST /:id/allocate`, `POST /:id/return`.
  - `src/modules/recruitment/recruitment.routes.ts` — created (existing `recruitmentRouter` in `app.ts` retained).
- **Frontend (`ga-hrms`):**
  - `src/pages/time/components/AttendancePolicySettingsView.tsx` — period lock persisted via `/attendance/periods`.
  - `src/lib/hrmsContext.tsx` — wired `markNotificationRead`, `markAllNotificationsRead`, `addJob`, `updateJobStatus`, `addCandidate`, `updateCandidateStage`, `addAsset`, `allocateAsset`, `returnAsset` to backend APIs.

---

## 2. Remaining Work — Saved for Last (Phase 6)

- **Phase 6 — Dynamic Policies, Templates & Appraisal Forms:**
  - Migrate 7 hardcoded policies & 4 declarations from `PolicyReaderModal.tsx` to DB CRUD.
  - Move email/letter templates and `SelfAssessmentForm.tsx` 21 questions & rating scales to DB CRUD.
  - Optional: delete old unused `scripts/seed-firestore.ts`.

---

## 3. Useful Notes for Next Developer
- **Docker:** `ga-hrms-api` (`:4000`) and `ga-hrms-postgres` (`:5432`) run cleanly. `ga-hrms-ngrok` was seen `Restarting (1)` (unrelated to email).
- **Security reminder:** Rotate the `hrmsadmin@gryphonacademy.co.in` mailbox password when moving to production (it was used for live SMTP testing during this session).
- **Seed cleanup:** Old unused `scripts/seed-firestore.ts` still sits in the repo (imports deleted `../src/lib/seedData`) — safe to delete.

