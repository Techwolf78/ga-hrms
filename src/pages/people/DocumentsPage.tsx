import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileText,
  Upload,
  Download,
  Search,
  CheckCircle2,
  Trash2,
  ShieldCheck,
  Building2,
  Lock,
  Eye,
  FileCheck,
  UserCheck,
  Users,
  AlertTriangle,
  Clock,
  LayoutGrid,
  List,
  RefreshCw,
  XCircle,
  ClipboardCheck,
  RotateCcw,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { filterVisibleEmployees } from "../../lib/employeeStatus";
import {
  DOCUMENT_CATEGORIES,
  MANDATORY_CHECKLIST,
  getCategoryMeta,
  getDownloadUrl,
  getExpiryState,
  getSubtypeLabel,
  hasRealFile,
  shortFileFormat,
} from "../../lib/documentCatalog";
import { apiRequest } from "../../lib/apiClient";
import { Employee, EmployeeDocument } from "../../types/hrms";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Drawer } from "../../components/ui/Drawer";
import { DocumentUploadModal } from "../../components/documents/DocumentUploadModal";
import { DocumentPreviewModal } from "../../components/documents/DocumentPreviewModal";
import { formatDate } from "../../lib/utils";
import { useToast } from "../../lib/toastContext";

export function DocumentsPage() {
  const { documents: contextDocs, employees: allEmployees, departments } = useHrms();
  const employees = useMemo(() => filterVisibleEmployees(allEmployees), [allEmployees]);
  const { user } = useAuth();
  const toast = useToast();

  const role = user?.role || "EMPLOYEE";
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const isManager = role === "MANAGER";
  const isEmployee = role === "EMPLOYEE";

  // Keep local state hydrated straight from /employees/documents so both Vault & Profile stay exact
  const [docs, setDocs] = useState<EmployeeDocument[]>(contextDocs || []);
  const [loading, setLoading] = useState(false);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const fresh = await apiRequest<EmployeeDocument[]>("/employees/documents");
      if (Array.isArray(fresh)) {
        setDocs(fresh);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  // Current employee and real direct reports
  const currentEmployee = useMemo(
    () =>
      allEmployees.find(
        (e) => e.id === user?.employeeId || e.employeeCode === user?.employeeId
      ) ||
      allEmployees.find((e) => e.email === user?.email) ||
      null,
    [allEmployees, user]
  );

  const directReports = useMemo(
    () =>
      employees.filter(
        (e) =>
          (currentEmployee && e.managerId === currentEmployee.id) ||
          (user?.employeeId && e.managerId === user.employeeId)
      ),
    [employees, currentEmployee, user?.employeeId]
  );

  // Manager defaults to MY Personal Vault so personal uploaded docs appear immediately
  const [managerTab, setManagerTab] = useState<"MY" | "TEAM" | "POLICY">("MY");
  const [adminView, setAdminView] = useState<"ALL" | "GLOBAL">("ALL");

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [selectedDepartment, setSelectedDepartment] = useState("ALL");
  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"GRID" | "TABLE">("GRID");

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadDefaultGlobal, setUploadDefaultGlobal] = useState(false);
  const [uploadLockedEmp, setUploadLockedEmp] = useState<Pick<
    Employee,
    "id" | "firstName" | "lastName" | "employeeCode"
  > | null>(null);
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<EmployeeDocument | null>(null);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);

  const isGlobalDoc = (doc: EmployeeDocument) =>
    Boolean(doc.isGlobal || !doc.employeeId || doc.employeeId === "ALL");

  const isOwnDoc = useCallback(
    (doc: EmployeeDocument) =>
      Boolean(
        (currentEmployee &&
          (doc.employeeId === currentEmployee.id ||
            doc.employeeId === currentEmployee.employeeCode)) ||
          (user?.employeeId && doc.employeeId === user.employeeId)
      ),
    [currentEmployee, user?.employeeId]
  );

  const isTeamDoc = useCallback(
    (doc: EmployeeDocument) =>
      directReports.some(
        (dr) => dr.id === doc.employeeId || dr.employeeCode === doc.employeeId
      ),
    [directReports]
  );

  // Tab counts
  const myDocsCount = useMemo(() => docs.filter(isOwnDoc).length, [docs, isOwnDoc]);
  const teamDocsCount = useMemo(() => docs.filter(isTeamDoc).length, [docs, isTeamDoc]);
  const policyDocsCount = useMemo(() => docs.filter(isGlobalDoc).length, [docs]);

  // Base scope by role & active tab
  const scopedDocs = useMemo(() => {
    if (isAdmin) {
      return adminView === "GLOBAL" ? docs.filter(isGlobalDoc) : docs;
    }
    if (isManager) {
      if (managerTab === "TEAM") return docs.filter(isTeamDoc);
      if (managerTab === "POLICY") return docs.filter(isGlobalDoc);
      return docs.filter(isOwnDoc);
    }
    return docs.filter((doc) => isOwnDoc(doc) || isGlobalDoc(doc));
  }, [docs, isAdmin, adminView, isManager, managerTab, isOwnDoc, isTeamDoc]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedDocs.filter((doc) => {
      if (selectedCategory !== "ALL" && doc.category !== selectedCategory) return false;

      if (selectedStatus === "MISSING_FILE" && hasRealFile(doc)) return false;
      if (selectedStatus === "EXPIRING") {
        const st = getExpiryState(doc.expiryDate);
        if (st !== "EXPIRING_SOON" && st !== "EXPIRED") return false;
      }
      if (
        (selectedStatus === "PENDING" ||
          selectedStatus === "VERIFIED" ||
          selectedStatus === "REJECTED") &&
        (doc.status || "PENDING") !== selectedStatus
      ) {
        return false;
      }

      const emp = allEmployees.find(
        (e) => e.id === doc.employeeId || e.employeeCode === doc.employeeId
      );

      if (isAdmin && adminView === "ALL") {
        if (selectedDepartment !== "ALL" && emp?.departmentId !== selectedDepartment)
          return false;
        if (selectedEmployeeFilter !== "ALL" && doc.employeeId !== selectedEmployeeFilter)
          return false;
      }

      if (!q) return true;
      const ownerName = emp ? `${emp.firstName} ${emp.lastName} ${emp.employeeCode}`.toLowerCase() : "";
      const subtype = (getSubtypeLabel(doc.category, doc.documentType) || "").toLowerCase();
      return (
        (doc.title || "").toLowerCase().includes(q) ||
        (doc.originalFileName || "").toLowerCase().includes(q) ||
        subtype.includes(q) ||
        ownerName.includes(q)
      );
    });
  }, [
    scopedDocs,
    selectedCategory,
    selectedStatus,
    selectedDepartment,
    selectedEmployeeFilter,
    searchQuery,
    allEmployees,
    isAdmin,
    adminView,
  ]);

  const kpi = useMemo(() => {
    const total = scopedDocs.length;
    const verified = scopedDocs.filter((d) => hasRealFile(d) && d.status === "VERIFIED").length;
    const pending = scopedDocs.filter((d) => hasRealFile(d) && (d.status || "PENDING") === "PENDING").length;
    const issues = scopedDocs.filter(
      (d) =>
        !hasRealFile(d) ||
        d.status === "REJECTED" ||
        getExpiryState(d.expiryDate) === "EXPIRED" ||
        getExpiryState(d.expiryDate) === "EXPIRING_SOON"
    ).length;
    return { total, verified, pending, issues };
  }, [scopedDocs]);

  const canDeleteDoc = (doc: EmployeeDocument) => {
    if (isAdmin) return true;
    if (isGlobalDoc(doc)) return false;
    return isOwnDoc(doc) && doc.status !== "VERIFIED";
  };

  const handleVerify = async (
    doc: EmployeeDocument,
    status: "VERIFIED" | "REJECTED",
    rejectionReason?: string
  ) => {
    try {
      const targetPath = doc.employeeId || "global";
      const updated = await apiRequest<EmployeeDocument>(
        `/employees/${targetPath}/documents/${doc.id}/verify`,
        {
          method: "PATCH",
          body: JSON.stringify({ status, rejectionReason }),
        }
      );
      setDocs((prev) => prev.map((d) => (d.id === doc.id ? updated : d)));
      setPreviewDoc(updated);
      toast.success(`Document marked as ${status}.`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update verification status.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc) return;
    try {
      const targetPath = deletingDoc.isGlobal || !deletingDoc.employeeId ? "global" : deletingDoc.employeeId;
      await apiRequest(`/employees/${targetPath}/documents/${deletingDoc.id}`, {
        method: "DELETE",
      });
      setDocs((prev) => prev.filter((d) => d.id !== deletingDoc.id));
      if (previewDoc?.id === deletingDoc.id) setPreviewDoc(null);
      toast.info(`Deleted "${deletingDoc.title}".`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete document.");
    } finally {
      setDeletingDoc(null);
    }
  };

  const renderStatusBadge = (doc: EmployeeDocument) => {
    if (!hasRealFile(doc)) {
      return (
        <Badge variant="warning" size="sm" dot>
          No File Attached
        </Badge>
      );
    }
    const status = doc.status || "PENDING";
    if (status === "VERIFIED") {
      return (
        <Badge variant="success" size="sm" dot>
          Verified
        </Badge>
      );
    }
    if (status === "REJECTED") {
      return (
        <Badge variant="danger" size="sm" dot>
          Rejected
        </Badge>
      );
    }
    return (
      <Badge variant="warning" size="sm" dot>
        Pending Review
      </Badge>
    );
  };

  const getOwnerLabel = (doc: EmployeeDocument) => {
    if (isGlobalDoc(doc)) return "Company-Wide Policy";
    const emp = allEmployees.find(
      (e) => e.id === doc.employeeId || e.employeeCode === doc.employeeId
    );
    return emp ? `${emp.firstName} ${emp.lastName} (${emp.employeeCode})` : doc.employeeId || "—";
  };

  const openUploadForSelfOrAdmin = (globalMode = false) => {
    setUploadDefaultGlobal(globalMode);
    setUploadLockedEmp(isAdmin ? null : currentEmployee);
    setIsUploadOpen(true);
  };

  const checklistRows = useMemo(() => {
    return employees.map((emp) => {
      const empDocs = docs.filter(
        (d) =>
          (d.employeeId === emp.id || d.employeeId === emp.employeeCode) &&
          hasRealFile(d)
      );
      const presentCodes = new Set(empDocs.map((d) => d.documentType).filter(Boolean));
      const missing = MANDATORY_CHECKLIST.filter((m) => !presentCodes.has(m.code));
      return {
        emp,
        uploaded: MANDATORY_CHECKLIST.length - missing.length,
        total: MANDATORY_CHECKLIST.length,
        missing,
      };
    });
  }, [employees, docs]);

  const resetFilters = () => {
    setSelectedCategory("ALL");
    setSelectedStatus("ALL");
    setSelectedDepartment("ALL");
    setSelectedEmployeeFilter("ALL");
    setSearchQuery("");
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            {isAdmin && "Corporate Document Compliance Vault"}
            {isManager && "Team Document Verification & Vault"}
            {isEmployee && "My Document Vault"}
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            {isAdmin
              ? "Manage, verify, and audit real employee documents (KYC, contracts, tax, compliance) and company-wide policies."
              : isManager
              ? "Access your personal documents, review direct reports' files (read-only), and read company policies."
              : "Upload and access your KYC proofs, degrees, experience letters, tax forms, and company policies."}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchDocuments()}
            isLoading={loading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
          {isAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsChecklistOpen(true)}
              leftIcon={<ClipboardCheck className="w-3.5 h-3.5" />}
            >
              Compliance Checklist
            </Button>
          )}
          <Button
            onClick={() => openUploadForSelfOrAdmin(isAdmin && adminView === "GLOBAL")}
            variant="primary"
            size="sm"
            leftIcon={<Upload className="w-3.5 h-3.5" />}
          >
            {isAdmin
              ? adminView === "GLOBAL"
                ? "Publish Policy"
                : "Upload Document"
              : "Upload My Document"}
          </Button>
        </div>
      </div>

      {/* Role Notice */}
      <div className="p-3 rounded-2xl border border-[#DDE3EA] bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#A3E635]/20 text-[#111312] border border-[#80B6A1]/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <p className="text-[11px] text-[#4B5D6B]">
            Real file storage (PDF, images, Word, Excel — max 5 MB) with server-computed SHA-256
            checksums, expiring signed access URLs, and full audit logging. Synced directly with
            each employee&apos;s Profile → Documents tab.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-[#697586] shrink-0">
          <Lock className="w-3.5 h-3.5 text-[#111312]" />
          <span>Role-Scoped Access</span>
        </div>
      </div>

      {/* Scope Tabs */}
      {isAdmin && (
        <div className="inline-flex p-1 bg-white rounded-xl border border-[#DDE3EA] gap-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setAdminView("ALL")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              adminView === "ALL"
                ? "bg-[#111312] text-white"
                : "text-[#697586] hover:text-[#1B2430]"
            }`}
          >
            All Documents ({docs.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminView("GLOBAL")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              adminView === "GLOBAL"
                ? "bg-[#111312] text-white"
                : "text-[#697586] hover:text-[#1B2430]"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Company-Wide Policies ({policyDocsCount})</span>
          </button>
        </div>
      )}

      {isManager && (
        <div className="inline-flex flex-wrap p-1 bg-white rounded-xl border border-[#DDE3EA] gap-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setManagerTab("MY")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              managerTab === "MY"
                ? "bg-[#111312] text-white"
                : "text-[#697586] hover:text-[#1B2430]"
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>My Personal Vault ({myDocsCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setManagerTab("TEAM")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              managerTab === "TEAM"
                ? "bg-[#111312] text-white"
                : "text-[#697586] hover:text-[#1B2430]"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Direct Reports ({teamDocsCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setManagerTab("POLICY")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              managerTab === "POLICY"
                ? "bg-[#111312] text-white"
                : "text-[#697586] hover:text-[#1B2430]"
            }`}
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>Company Policies ({policyDocsCount})</span>
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setSelectedStatus("ALL")}
          className={`text-left p-3.5 rounded-xl border bg-white transition-all ${
            selectedStatus === "ALL"
              ? "border-[#111312] ring-2 ring-[#111312]/10"
              : "border-[#DDE3EA] hover:border-[#b8c2cc]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#697586]">Documents in View</span>
            <FileText className="w-4 h-4 text-[#111312]" />
          </div>
          <p className="text-2xl font-bold text-[#1B2430] mt-2 tabular-nums">{kpi.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatus("VERIFIED")}
          className={`text-left p-3.5 rounded-xl border bg-white transition-all ${
            selectedStatus === "VERIFIED"
              ? "border-emerald-400 ring-2 ring-emerald-500/10"
              : "border-[#DDE3EA] hover:border-[#b8c2cc]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#697586]">Verified</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-2 tabular-nums">{kpi.verified}</p>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatus("PENDING")}
          className={`text-left p-3.5 rounded-xl border bg-white transition-all ${
            selectedStatus === "PENDING"
              ? "border-amber-400 ring-2 ring-amber-500/10"
              : "border-[#DDE3EA] hover:border-[#b8c2cc]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#697586]">Pending Review</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700 mt-2 tabular-nums">{kpi.pending}</p>
        </button>

        <button
          type="button"
          onClick={() => setSelectedStatus("MISSING_FILE")}
          className={`text-left p-3.5 rounded-xl border bg-white transition-all ${
            selectedStatus === "MISSING_FILE"
              ? "border-rose-400 ring-2 ring-rose-500/10"
              : "border-[#DDE3EA] hover:border-[#b8c2cc]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#697586]">Action Needed</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-bold text-rose-700 mt-2 tabular-nums">{kpi.issues}</p>
          <p className="text-[10px] text-[#697586]">Missing file / rejected / expiring</p>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white p-3.5 rounded-xl border border-[#DDE3EA] shadow-2xs space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
              selectedCategory === "ALL"
                ? "bg-[#111312] text-white border-[#111312]"
                : "bg-[#F7F9FB] text-[#4B5D6B] border-[#DDE3EA] hover:border-[#111312]"
            }`}
          >
            All ({scopedDocs.length})
          </button>
          {DOCUMENT_CATEGORIES.map((cat) => {
            const count = scopedDocs.filter((d) => d.category === cat.id).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
                  active
                    ? "bg-[#111312] text-white border-[#111312]"
                    : "bg-[#F7F9FB] text-[#4B5D6B] border-[#DDE3EA] hover:border-[#111312]"
                }`}
              >
                {cat.shortLabel} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative min-w-[200px] flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, type, filename, employee..."
                className="w-full h-8.5 pl-9 pr-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg text-[#1B2430] placeholder-[#697586] focus:bg-white focus:outline-none focus:border-[#111312]"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg text-[#1B2430]"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending Review</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
              <option value="EXPIRING">Expiring / Expired</option>
              <option value="MISSING_FILE">No File Attached</option>
            </select>

            {isAdmin && adminView === "ALL" && (
              <>
                <select
                  aria-label="Filter by department"
                  value={selectedDepartment}
                  onChange={(e) => {
                    setSelectedDepartment(e.target.value);
                    setSelectedEmployeeFilter("ALL");
                  }}
                  className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg text-[#1B2430]"
                >
                  <option value="ALL">All Depts</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by employee"
                  value={selectedEmployeeFilter}
                  onChange={(e) => setSelectedEmployeeFilter(e.target.value)}
                  className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg text-[#1B2430] max-w-[190px]"
                >
                  <option value="ALL">All Employees</option>
                  {employees
                    .filter((e) => selectedDepartment === "ALL" || e.departmentId === selectedDepartment)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName} ({e.employeeCode})
                      </option>
                    ))}
                </select>
              </>
            )}

            {(selectedCategory !== "ALL" ||
              selectedStatus !== "ALL" ||
              selectedDepartment !== "ALL" ||
              selectedEmployeeFilter !== "ALL" ||
              searchQuery) && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-8.5 px-2 text-xs text-[#697586] hover:text-[#1B2430] flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="inline-flex p-0.5 bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode("GRID")}
              aria-label="Grid view"
              className={`p-1.5 rounded-md ${
                viewMode === "GRID" ? "bg-white text-[#111312] shadow-2xs" : "text-[#697586]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("TABLE")}
              aria-label="Table view"
              className={`p-1.5 rounded-md ${
                viewMode === "TABLE" ? "bg-white text-[#111312] shadow-2xs" : "text-[#697586]"
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Document Content */}
      {filteredDocs.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-xl border border-[#DDE3EA] space-y-2">
          <FileText className="w-10 h-10 text-[#697586]/40 mx-auto" />
          <h3 className="text-sm font-bold text-[#1B2430]">No Documents Found</h3>
          <p className="text-xs text-[#697586]">
            {isManager && managerTab === "TEAM" && directReports.length === 0
              ? "You currently have no direct reports assigned."
              : "Upload a real PDF, image, or Office document to populate this vault."}
          </p>
        </div>
      ) : viewMode === "GRID" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocs.map((doc) => {
            const catMeta = getCategoryMeta(doc.category);
            const subtype = getSubtypeLabel(doc.category, doc.documentType);
            const real = hasRealFile(doc);
            const expiryState = getExpiryState(doc.expiryDate);

            return (
              <div
                key={doc.id}
                className="bg-white p-4 rounded-xl border border-[#DDE3EA] hover:border-[#111312]/40 hover:shadow-sm transition-all flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-9 h-9 rounded-lg bg-[#111312]/10 text-[#111312] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="flex items-center gap-1 flex-wrap justify-end">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${catMeta.badgeClass}`}
                      >
                        {catMeta.shortLabel}
                      </span>
                      <Badge variant="neutral" size="sm" className="font-mono text-[10px]">
                        {shortFileFormat(doc.fileType || doc.originalFileName)}
                      </Badge>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-[#1B2430] line-clamp-2 leading-snug">
                      {doc.title}
                    </h4>
                    {subtype && subtype !== doc.title && (
                      <p className="text-[11px] text-[#4B5D6B] mt-0.5">{subtype}</p>
                    )}
                    <p className="text-[11px] text-[#697586] mt-1">{getOwnerLabel(doc)}</p>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#697586]">
                    <span>{doc.fileSize}</span>
                    <span>{formatDate(doc.uploadDate)}</span>
                  </div>

                  {doc.expiryDate && (
                    <p
                      className={`text-[11px] font-semibold flex items-center gap-1 ${
                        expiryState === "EXPIRED"
                          ? "text-[#C62828]"
                          : expiryState === "EXPIRING_SOON"
                          ? "text-amber-700"
                          : "text-[#4B5D6B]"
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      Expires {formatDate(doc.expiryDate)}
                      {expiryState === "EXPIRED"
                        ? " (Expired)"
                        : expiryState === "EXPIRING_SOON"
                        ? " (Soon)"
                        : ""}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#EDF1F6] flex items-center justify-between gap-2">
                  {renderStatusBadge(doc)}
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      title={real ? "Preview" : "Details"}
                      onClick={() => setPreviewDoc(doc)}
                      className="h-7 w-7 p-0 text-[#111312] hover:bg-[#111312]/10"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </Button>
                    {real && (
                      <a
                        href={getDownloadUrl(doc.r2Key!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Download"
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#111312] hover:bg-[#111312]/10"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {canDeleteDoc(doc) && (
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => setDeletingDoc(doc)}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#697586] hover:text-[#C62828] hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#DDE3EA] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                <th className="py-3 px-4">Document</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Format / Size</th>
                <th className="py-3 px-4">Uploaded</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF1F6]">
              {filteredDocs.map((doc) => {
                const catMeta = getCategoryMeta(doc.category);
                const real = hasRealFile(doc);
                return (
                  <tr key={doc.id} className="hover:bg-[#F7F9FB]/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#1B2430]">{doc.title}</p>
                      <p className="text-[11px] text-[#697586]">
                        {getSubtypeLabel(doc.category, doc.documentType) || doc.originalFileName || "—"}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#4B5D6B]">{getOwnerLabel(doc)}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${catMeta.badgeClass}`}
                      >
                        {catMeta.shortLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#4B5D6B] whitespace-nowrap">
                      {shortFileFormat(doc.fileType || doc.originalFileName)} &bull; {doc.fileSize}
                    </td>
                    <td className="py-3 px-4 text-[#697586] whitespace-nowrap">
                      {formatDate(doc.uploadDate)}
                    </td>
                    <td className="py-3 px-4">{renderStatusBadge(doc)}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="p-1.5 rounded-md hover:bg-[#111312]/10 text-[#111312]"
                          title="Preview"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {real && (
                          <a
                            href={getDownloadUrl(doc.r2Key!)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-md hover:bg-[#111312]/10 text-[#111312]"
                            title="Download"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {canDeleteDoc(doc) && (
                          <button
                            type="button"
                            onClick={() => setDeletingDoc(doc)}
                            className="p-1.5 rounded-md hover:bg-rose-50 text-[#697586] hover:text-[#C62828]"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Upload Modal (shared) */}
      <DocumentUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        lockedEmployee={uploadLockedEmp}
        employees={employees}
        canUploadGlobal={isAdmin}
        defaultGlobal={uploadDefaultGlobal}
        onUploaded={(saved) => {
          setDocs((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
          void fetchDocuments();
        }}
      />

      {/* Preview / Verify Modal (shared) */}
      <DocumentPreviewModal
        doc={previewDoc}
        ownerLabel={previewDoc ? getOwnerLabel(previewDoc) : undefined}
        canVerify={isAdmin}
        canDelete={previewDoc ? canDeleteDoc(previewDoc) : false}
        onClose={() => setPreviewDoc(null)}
        onVerify={handleVerify}
        onDelete={(doc) => setDeletingDoc(doc)}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deletingDoc}
        onClose={() => setDeletingDoc(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete Document"
        description={
          deletingDoc
            ? `Permanently delete "${deletingDoc.title}" and its stored file? This action cannot be undone.`
            : ""
        }
        confirmText="Delete"
        variant="danger"
      />

      {/* Admin Compliance Checklist Drawer */}
      <Drawer
        isOpen={isChecklistOpen}
        onClose={() => setIsChecklistOpen(false)}
        title="Mandatory Corporate Document Checklist"
        subtitle={`${MANDATORY_CHECKLIST.length} mandatory document types per employee`}
      >
        <div className="space-y-3">
          {checklistRows.map(({ emp, uploaded, total, missing }) => (
            <div
              key={emp.id}
              className="p-3 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#1B2430]">
                    {emp.firstName} {emp.lastName}
                  </p>
                  <p className="text-[11px] font-mono text-[#697586]">{emp.employeeCode}</p>
                </div>
                <Badge variant={missing.length === 0 ? "success" : "warning"} size="sm">
                  {uploaded} / {total}
                </Badge>
              </div>
              {missing.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {missing.map((m) => (
                    <span
                      key={m.code}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-rose-50 text-[#C62828] border border-rose-200 inline-flex items-center gap-1"
                    >
                      <XCircle className="w-2.5 h-2.5" />
                      {m.label}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-emerald-700 font-semibold">
                  All mandatory corporate documents uploaded
                </p>
              )}
            </div>
          ))}
        </div>
      </Drawer>
    </div>
  );
}
