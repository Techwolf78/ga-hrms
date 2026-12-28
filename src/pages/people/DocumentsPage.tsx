import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileText,
  Upload,
  Download,
  Search,
  Trash2,
  Eye,
  Check,
  ChevronRight,
  ChevronDown,
  RefreshCw,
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
import { DocumentCategory, Employee, EmployeeDocument } from "../../types/hrms";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DocumentUploadModal } from "../../components/documents/DocumentUploadModal";
import { DocumentPreviewModal } from "../../components/documents/DocumentPreviewModal";
import { Avatar } from "../../components/ui/Avatar";
import { formatDate } from "../../lib/utils";
import { useToast } from "../../lib/toastContext";

function StatusDot({ doc }: { doc: EmployeeDocument }) {
  if (!hasRealFile(doc)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-[#9A3412] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
        No file
      </span>
    );
  }
  const expiry = getExpiryState(doc.expiryDate);
  if (expiry === "EXPIRED") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-[#B91C1C] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
        Expired
      </span>
    );
  }
  if (doc.status === "VERIFIED") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-[#374151] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
        Verified
      </span>
    );
  }
  if (doc.status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-[#B91C1C] whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[#6B7280] whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
      Pending
    </span>
  );
}

export function DocumentsPage() {
  const { documents: contextDocs, employees: allEmployees, departments } = useHrms();
  const employees = useMemo(() => filterVisibleEmployees(allEmployees), [allEmployees]);
  const { user } = useAuth();
  const toast = useToast();

  const role = user?.role || "EMPLOYEE";
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const isManager = role === "MANAGER";

  const [docs, setDocs] = useState<EmployeeDocument[]>(contextDocs || []);
  const [loading, setLoading] = useState(false);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const fresh = await apiRequest<EmployeeDocument[]>("/employees/documents");
      if (Array.isArray(fresh)) setDocs(fresh);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  const deptNameById = useMemo(
    () => new Map(departments.map((d) => [d.id, d.name])),
    [departments]
  );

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

  // Clean role-appropriate tabs
  type TabKey = "BY_EMPLOYEE" | "ALL_FILES" | "MY" | "POLICIES";
  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    isAdmin ? "BY_EMPLOYEE" : "MY"
  );

  // Employee master-detail state
  const [empSearch, setEmpSearch] = useState("");
  const [empFilter, setEmpFilter] = useState<"ALL" | "PENDING" | "ISSUES">("ALL");
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [showEmptyEmps, setShowEmptyEmps] = useState(false);
  const [verifyingAll, setVerifyingAll] = useState(false);

  // Flat table filter state
  const [tableSearch, setTableSearch] = useState("");
  const [tableCategory, setTableCategory] = useState<string>("ALL");
  const [tableStatus, setTableStatus] = useState<string>("ALL");

  // Upload / Preview / Delete state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadDefaultGlobal, setUploadDefaultGlobal] = useState(false);
  const [uploadDefaultCategory, setUploadDefaultCategory] = useState<DocumentCategory>("IDENTITY");
  const [uploadDefaultType, setUploadDefaultType] = useState<string | undefined>(undefined);
  const [uploadDefaultTitle, setUploadDefaultTitle] = useState("");
  const [uploadLockedEmp, setUploadLockedEmp] = useState<Pick<
    Employee,
    "id" | "firstName" | "lastName" | "employeeCode"
  > | null>(null);
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<EmployeeDocument | null>(null);
  const [confirmVerifyAll, setConfirmVerifyAll] = useState<EmployeeDocument[] | null>(null);

  const policyDocs = useMemo(() => docs.filter(isGlobalDoc), [docs]);
  const employeeDocs = useMemo(() => docs.filter((d) => !isGlobalDoc(d)), [docs]);

  const docsByEmployeeId = useMemo(() => {
    const map = new Map<string, EmployeeDocument[]>();
    for (const d of employeeDocs) {
      if (!d.employeeId) continue;
      const emp = allEmployees.find(
        (e) => e.id === d.employeeId || e.employeeCode === d.employeeId
      );
      const key = emp?.id || d.employeeId;
      const list = map.get(key) || [];
      list.push(d);
      map.set(key, list);
    }
    return map;
  }, [employeeDocs, allEmployees]);

  // Roster for master-detail pane (Admin: all visible employees; Manager: direct reports)
  const rosterPool = useMemo(
    () => (isAdmin ? employees : directReports),
    [isAdmin, employees, directReports]
  );

  const rosterEntries = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return rosterPool
      .map((emp) => {
        const list = docsByEmployeeId.get(emp.id) || [];
        const pendingCount = list.filter(
          (d) => hasRealFile(d) && (d.status || "PENDING") === "PENDING"
        ).length;
        const issueCount = list.filter(
          (d) =>
            !hasRealFile(d) ||
            d.status === "REJECTED" ||
            getExpiryState(d.expiryDate) === "EXPIRED"
        ).length;
        const verifiedCount = list.filter(
          (d) => hasRealFile(d) && d.status === "VERIFIED"
        ).length;
        return {
          emp,
          docs: list,
          total: list.length,
          pendingCount,
          issueCount,
          verifiedCount,
        };
      })
      .filter((item) => {
        if (empFilter === "PENDING" && item.pendingCount === 0) return false;
        if (empFilter === "ISSUES" && item.issueCount === 0) return false;
        if (!q) return true;
        const dept = (deptNameById.get(item.emp.departmentId) || "").toLowerCase();
        return (
          `${item.emp.firstName} ${item.emp.lastName}`.toLowerCase().includes(q) ||
          item.emp.employeeCode.toLowerCase().includes(q) ||
          dept.includes(q)
        );
      })
      .sort((a, b) => {
        if (a.issueCount !== b.issueCount) return b.issueCount - a.issueCount;
        if (a.pendingCount !== b.pendingCount) return b.pendingCount - a.pendingCount;
        if (a.total !== b.total) return b.total - a.total;
        return `${a.emp.firstName} ${a.emp.lastName}`.localeCompare(
          `${b.emp.firstName} ${b.emp.lastName}`
        );
      });
  }, [rosterPool, docsByEmployeeId, empSearch, empFilter, deptNameById]);

  const withDocs = useMemo(
    () => rosterEntries.filter((r) => r.total > 0),
    [rosterEntries]
  );
  const withoutDocs = useMemo(
    () => rosterEntries.filter((r) => r.total === 0),
    [rosterEntries]
  );

  // Auto-select first employee with documents
  useEffect(() => {
    if (activeTab !== "BY_EMPLOYEE") return;
    const existsInPool = rosterEntries.some((r) => r.emp.id === selectedEmpId);
    if (!existsInPool) {
      setSelectedEmpId(withDocs[0]?.emp.id || rosterEntries[0]?.emp.id || null);
    }
  }, [activeTab, rosterEntries, withDocs, selectedEmpId]);

  const activeFolderEmployee = useMemo(() => {
    if (activeTab === "MY") return currentEmployee;
    if (activeTab === "BY_EMPLOYEE") {
      return rosterPool.find((e) => e.id === selectedEmpId) || null;
    }
    return null;
  }, [activeTab, currentEmployee, rosterPool, selectedEmpId]);

  const activeFolderDocs = useMemo(() => {
    if (!activeFolderEmployee) return [];
    if (activeTab === "MY") return docs.filter(isOwnDoc);
    return docsByEmployeeId.get(activeFolderEmployee.id) || [];
  }, [activeFolderEmployee, activeTab, docs, isOwnDoc, docsByEmployeeId]);

  const activeGroupedDocs = useMemo(() => {
    const groups = new Map<DocumentCategory, EmployeeDocument[]>();
    for (const d of activeFolderDocs) {
      const list = groups.get(d.category) || [];
      list.push(d);
      groups.set(d.category, list);
    }
    return DOCUMENT_CATEGORIES.filter((c) => groups.has(c.id)).map((c) => ({
      meta: c,
      docs: groups.get(c.id)!,
    }));
  }, [activeFolderDocs]);

  const activeMissingMandatory = useMemo(() => {
    const present = new Set(
      activeFolderDocs.filter((d) => hasRealFile(d) && d.documentType).map((d) => d.documentType)
    );
    return MANDATORY_CHECKLIST.filter((m) => !present.has(m.code));
  }, [activeFolderDocs]);

  const activePendingRealDocs = useMemo(
    () => activeFolderDocs.filter((d) => hasRealFile(d) && (d.status || "PENDING") === "PENDING"),
    [activeFolderDocs]
  );

  const flatRows = useMemo(() => {
    const source = activeTab === "POLICIES" ? policyDocs : employeeDocs;
    const q = tableSearch.trim().toLowerCase();
    return source.filter((doc) => {
      if (activeTab !== "POLICIES" && tableCategory !== "ALL" && doc.category !== tableCategory) {
        return false;
      }
      if (tableStatus === "MISSING_FILE" && hasRealFile(doc)) return false;
      if (tableStatus === "EXPIRING") {
        const s = getExpiryState(doc.expiryDate);
        if (s !== "EXPIRED" && s !== "EXPIRING_SOON") return false;
      }
      if (
        (tableStatus === "PENDING" || tableStatus === "VERIFIED" || tableStatus === "REJECTED") &&
        (doc.status || "PENDING") !== tableStatus
      ) {
        return false;
      }
      if (!q) return true;
      const emp = allEmployees.find(
        (e) => e.id === doc.employeeId || e.employeeCode === doc.employeeId
      );
      const owner = emp ? `${emp.firstName} ${emp.lastName} ${emp.employeeCode}`.toLowerCase() : "";
      return (
        doc.title.toLowerCase().includes(q) ||
        (doc.originalFileName || "").toLowerCase().includes(q) ||
        (getSubtypeLabel(doc.category, doc.documentType) || "").toLowerCase().includes(q) ||
        owner.includes(q)
      );
    });
  }, [activeTab, policyDocs, employeeDocs, tableSearch, tableCategory, tableStatus, allEmployees]);

  const summary = useMemo(() => {
    const total = employeeDocs.length;
    const pending = employeeDocs.filter(
      (d) => hasRealFile(d) && (d.status || "PENDING") === "PENDING"
    ).length;
    const issues = employeeDocs.filter(
      (d) => !hasRealFile(d) || d.status === "REJECTED" || getExpiryState(d.expiryDate) === "EXPIRED"
    ).length;
    return { total, pending, issues };
  }, [employeeDocs]);

  const canDeleteDoc = (doc: EmployeeDocument) => {
    if (isAdmin) return true;
    if (isGlobalDoc(doc)) return false;
    return isOwnDoc(doc) && doc.status !== "VERIFIED";
  };

  const getOwnerLabel = (doc: EmployeeDocument) => {
    if (isGlobalDoc(doc)) return "Company-wide";
    const emp = allEmployees.find(
      (e) => e.id === doc.employeeId || e.employeeCode === doc.employeeId
    );
    return emp ? `${emp.firstName} ${emp.lastName} (${emp.employeeCode})` : doc.employeeId || "—";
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
      if (previewDoc?.id === doc.id) setPreviewDoc(updated);
      toast.success(status === "VERIFIED" ? `Verified "${doc.title}".` : `Rejected "${doc.title}".`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update verification status.");
    }
  };

  const handleVerifyAllPending = async () => {
    if (!confirmVerifyAll || confirmVerifyAll.length === 0) return;
    setVerifyingAll(true);
    let okCount = 0;
    try {
      for (const doc of confirmVerifyAll) {
        const targetPath = doc.employeeId || "global";
        const updated = await apiRequest<EmployeeDocument>(
          `/employees/${targetPath}/documents/${doc.id}/verify`,
          {
            method: "PATCH",
            body: JSON.stringify({ status: "VERIFIED" }),
          }
        );
        setDocs((prev) => prev.map((d) => (d.id === doc.id ? updated : d)));
        okCount++;
      }
      toast.success(`Verified ${okCount} document${okCount === 1 ? "" : "s"}.`);
    } catch (err: any) {
      toast.error(err?.message || "Stopped while verifying documents.");
    } finally {
      setVerifyingAll(false);
      setConfirmVerifyAll(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc) return;
    try {
      const targetPath =
        deletingDoc.isGlobal || !deletingDoc.employeeId ? "global" : deletingDoc.employeeId;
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

  const openUploadModal = (opts?: {
    emp?: Employee | null;
    global?: boolean;
    category?: DocumentCategory;
    documentType?: string;
    title?: string;
  }) => {
    setUploadDefaultGlobal(Boolean(opts?.global));
    setUploadLockedEmp(opts?.emp ? opts.emp : isAdmin ? null : currentEmployee);
    setUploadDefaultCategory(opts?.category || (opts?.global ? "COMPANY_POLICY" : "IDENTITY"));
    setUploadDefaultType(opts?.documentType);
    setUploadDefaultTitle(opts?.title || "");
    setIsUploadOpen(true);
  };

  const canUploadIntoActiveFolder =
    Boolean(activeFolderEmployee) && (isAdmin || activeTab === "MY");

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#111312] tracking-tight">Documents</h1>
          <p className="text-xs text-[#6B7280] mt-0.5 tabular-nums">
            {summary.total} {summary.total === 1 ? "file" : "files"}
            {summary.pending > 0 ? ` · ${summary.pending} pending review` : ""}
            {summary.issues > 0 ? ` · ${summary.issues} need attention` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchDocuments()}
            disabled={loading}
            title="Refresh"
            className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#E5E7EB] bg-white text-[#4B5563] hover:text-[#111312] hover:bg-[#F9FAFB] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <Button
            size="sm"
            variant="primary"
            onClick={() =>
              openUploadModal({
                global: activeTab === "POLICIES" && isAdmin,
                emp:
                  activeTab === "BY_EMPLOYEE" && isAdmin
                    ? activeFolderEmployee
                    : !isAdmin
                    ? currentEmployee
                    : null,
              })
            }
            leftIcon={<Upload className="w-3.5 h-3.5" />}
            className="h-8 px-3 rounded-md text-xs font-medium bg-[#111312] text-white hover:bg-black"
          >
            {activeTab === "POLICIES" && isAdmin ? "Publish policy" : "Upload"}
          </Button>
        </div>
      </div>

      {/* Minimal Underline Tabs */}
      <div className="border-b border-[#E5E7EB] flex items-center gap-6 text-xs font-medium">
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab("BY_EMPLOYEE")}
              className={`pb-2.5 border-b-2 -mb-px transition-colors ${
                activeTab === "BY_EMPLOYEE"
                  ? "border-[#111312] text-[#111312]"
                  : "border-transparent text-[#6B7280] hover:text-[#111312]"
              }`}
            >
              By employee
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("ALL_FILES")}
              className={`pb-2.5 border-b-2 -mb-px transition-colors tabular-nums ${
                activeTab === "ALL_FILES"
                  ? "border-[#111312] text-[#111312]"
                  : "border-transparent text-[#6B7280] hover:text-[#111312]"
              }`}
            >
              All files <span className="text-[#9CA3AF] ml-1">{employeeDocs.length}</span>
            </button>
          </>
        )}
        {!isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab("MY")}
            className={`pb-2.5 border-b-2 -mb-px transition-colors tabular-nums ${
              activeTab === "MY"
                ? "border-[#111312] text-[#111312]"
                : "border-transparent text-[#6B7280] hover:text-[#111312]"
            }`}
          >
            My documents{" "}
            <span className="text-[#9CA3AF] ml-1">{docs.filter(isOwnDoc).length}</span>
          </button>
        )}
        {isManager && (
          <button
            type="button"
            onClick={() => setActiveTab("BY_EMPLOYEE")}
            className={`pb-2.5 border-b-2 -mb-px transition-colors tabular-nums ${
              activeTab === "BY_EMPLOYEE"
                ? "border-[#111312] text-[#111312]"
                : "border-transparent text-[#6B7280] hover:text-[#111312]"
            }`}
          >
            Direct reports{" "}
            <span className="text-[#9CA3AF] ml-1">{directReports.length}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab("POLICIES")}
          className={`pb-2.5 border-b-2 -mb-px transition-colors tabular-nums ${
            activeTab === "POLICIES"
              ? "border-[#111312] text-[#111312]"
              : "border-transparent text-[#6B7280] hover:text-[#111312]"
          }`}
        >
          Policies <span className="text-[#9CA3AF] ml-1">{policyDocs.length}</span>
        </button>
      </div>

      {/* VIEW 1: MASTER-DETAIL (BY EMPLOYEE) */}
      {activeTab === "BY_EMPLOYEE" && (
        <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
          {/* Left Employee List */}
          <div className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-[#E5E7EB] flex flex-col">
            <div className="p-3 border-b border-[#E5E7EB] space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder="Filter employees..."
                  className="w-full h-8 pl-8 pr-2.5 text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-md text-[#111312] placeholder-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#111312]"
                />
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium">
                {(
                  [
                    ["ALL", "All"],
                    ["PENDING", "Pending"],
                    ["ISSUES", "Issues"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEmpFilter(key)}
                    className={
                      empFilter === key
                        ? "text-[#111312] underline underline-offset-4"
                        : "text-[#6B7280] hover:text-[#111312]"
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-y-auto max-h-[560px] divide-y divide-[#F3F4F6]">
              {withDocs.map((row) => {
                const selected = row.emp.id === selectedEmpId;
                const dotColor =
                  row.issueCount > 0
                    ? "bg-[#DC2626]"
                    : row.pendingCount > 0
                    ? "bg-[#D97706]"
                    : "bg-[#16A34A]";
                return (
                  <button
                    key={row.emp.id}
                    type="button"
                    onClick={() => setSelectedEmpId(row.emp.id)}
                    className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors border-l-2 ${
                      selected
                        ? "bg-[#F3F4F6] border-l-[#111312]"
                        : "border-l-transparent hover:bg-[#F9FAFB]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={row.emp.avatar}
                        name={`${row.emp.firstName} ${row.emp.lastName}`}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#111312] truncate">
                          {row.emp.firstName} {row.emp.lastName}
                        </p>
                        <p className="text-[11px] text-[#6B7280] truncate">
                          {row.emp.employeeCode}
                          {deptNameById.get(row.emp.departmentId)
                            ? ` · ${deptNameById.get(row.emp.departmentId)}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-[#6B7280] tabular-nums">{row.total}</span>
                      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                    </div>
                  </button>
                );
              })}

              {withDocs.length === 0 && (
                <p className="px-3 py-6 text-xs text-[#6B7280] text-center">
                  No matching employees with files.
                </p>
              )}

              {withoutDocs.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowEmptyEmps((v) => !v)}
                    className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-medium text-[#6B7280] hover:text-[#111312] bg-[#F9FAFB]"
                  >
                    <span>No uploads yet ({withoutDocs.length})</span>
                    {showEmptyEmps ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {showEmptyEmps && (
                    <div className="divide-y divide-[#F3F4F6]">
                      {withoutDocs.map((row) => {
                        const selected = row.emp.id === selectedEmpId;
                        return (
                          <button
                            key={row.emp.id}
                            type="button"
                            onClick={() => setSelectedEmpId(row.emp.id)}
                            className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors border-l-2 ${
                              selected
                                ? "bg-[#F3F4F6] border-l-[#111312] text-[#111312]"
                                : "border-l-transparent text-[#6B7280] hover:bg-[#F9FAFB]"
                            }`}
                          >
                            <span className="truncate">
                              {row.emp.firstName} {row.emp.lastName}
                            </span>
                            <span className="text-[11px] font-mono text-[#9CA3AF]">
                              {row.emp.employeeCode}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Folder Pane */}
          <div className="lg:col-span-8 xl:col-span-9 p-5 flex flex-col">
            {activeFolderEmployee ? (
              <EmployeeFolderPane
                employee={activeFolderEmployee}
                departmentName={deptNameById.get(activeFolderEmployee.departmentId) || ""}
                groupedDocs={activeGroupedDocs}
                totalDocs={activeFolderDocs.length}
                missingMandatory={activeMissingMandatory}
                pendingCount={activePendingRealDocs.length}
                canVerify={isAdmin}
                canUpload={canUploadIntoActiveFolder}
                canDeleteDoc={canDeleteDoc}
                verifyingAll={verifyingAll}
                onPreview={setPreviewDoc}
                onVerify={(doc, status) => void handleVerify(doc, status)}
                onVerifyAll={() => setConfirmVerifyAll(activePendingRealDocs)}
                onDelete={setDeletingDoc}
                onUpload={(opts) => openUploadModal({ emp: activeFolderEmployee, ...opts })}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-[#6B7280]">
                Select an employee to view their documents.
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: MY DOCUMENTS (single clean folder) */}
      {activeTab === "MY" && (
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-5">
          {currentEmployee ? (
            <EmployeeFolderPane
              employee={currentEmployee}
              departmentName={deptNameById.get(currentEmployee.departmentId) || ""}
              groupedDocs={activeGroupedDocs}
              totalDocs={activeFolderDocs.length}
              missingMandatory={activeMissingMandatory}
              pendingCount={0}
              canVerify={false}
              canUpload
              canDeleteDoc={canDeleteDoc}
              verifyingAll={false}
              onPreview={setPreviewDoc}
              onVerify={() => undefined}
              onVerifyAll={() => undefined}
              onDelete={setDeletingDoc}
              onUpload={(opts) => openUploadModal({ emp: currentEmployee, ...opts })}
            />
          ) : (
            <p className="py-12 text-center text-xs text-[#6B7280]">
              No employee record is linked to your account.
            </p>
          )}
        </div>
      )}

      {/* VIEW 3: ALL FILES / POLICIES (clean hairline table) */}
      {(activeTab === "ALL_FILES" || activeTab === "POLICIES") && (
        <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
          <div className="p-3 border-b border-[#E5E7EB] flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Search title or employee..."
                className="w-full h-8 pl-8 pr-2.5 text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-md text-[#111312] placeholder-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#111312]"
              />
            </div>

            {activeTab !== "POLICIES" && (
              <select
                aria-label="Category"
                value={tableCategory}
                onChange={(e) => setTableCategory(e.target.value)}
                className="h-8 px-2.5 text-xs bg-white border border-[#E5E7EB] rounded-md text-[#374151] focus:outline-none focus:border-[#111312]"
              >
                <option value="ALL">All categories</option>
                {DOCUMENT_CATEGORIES.filter((c) => c.id !== "COMPANY_POLICY").map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Status"
              value={tableStatus}
              onChange={(e) => setTableStatus(e.target.value)}
              className="h-8 px-2.5 text-xs bg-white border border-[#E5E7EB] rounded-md text-[#374151] focus:outline-none focus:border-[#111312]"
            >
              <option value="ALL">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
              <option value="EXPIRING">Expiring / expired</option>
              <option value="MISSING_FILE">No file</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[11px] font-medium text-[#6B7280] bg-[#F9FAFB]">
                  <th className="py-2.5 px-4">Document</th>
                  {activeTab !== "POLICIES" && <th className="py-2.5 px-4">Employee</th>}
                  {activeTab !== "POLICIES" && <th className="py-2.5 px-4">Category</th>}
                  <th className="py-2.5 px-4">File</th>
                  <th className="py-2.5 px-4">Uploaded</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {flatRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={activeTab === "POLICIES" ? 5 : 7}
                      className="py-12 text-center text-[#6B7280]"
                    >
                      {activeTab === "POLICIES"
                        ? "No company policies published yet."
                        : "No matching documents."}
                    </td>
                  </tr>
                ) : (
                  flatRows.map((doc) => {
                    const real = hasRealFile(doc);
                    const catMeta = getCategoryMeta(doc.category);
                    return (
                      <tr key={doc.id} className="hover:bg-[#F9FAFB] transition-colors">
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="text-left font-medium text-[#111312] hover:underline flex items-center gap-2"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                            <span>{doc.title}</span>
                          </button>
                        </td>
                        {activeTab !== "POLICIES" && (
                          <td className="py-2.5 px-4 text-[#374151] whitespace-nowrap">
                            {getOwnerLabel(doc)}
                          </td>
                        )}
                        {activeTab !== "POLICIES" && (
                          <td className="py-2.5 px-4 text-[#6B7280] whitespace-nowrap">
                            {catMeta.shortLabel}
                          </td>
                        )}
                        <td className="py-2.5 px-4 text-[#6B7280] whitespace-nowrap tabular-nums">
                          {shortFileFormat(doc.fileType || doc.originalFileName)} · {doc.fileSize}
                        </td>
                        <td className="py-2.5 px-4 text-[#6B7280] whitespace-nowrap tabular-nums">
                          {formatDate(doc.uploadDate)}
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusDot doc={doc} />
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 text-[#6B7280]">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              title="Preview"
                              className="p-1.5 rounded hover:bg-[#E5E7EB]/60 hover:text-[#111312]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {real && (
                              <a
                                href={getDownloadUrl(doc.r2Key!)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Download"
                                className="p-1.5 rounded hover:bg-[#E5E7EB]/60 hover:text-[#111312]"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {isAdmin && real && (doc.status || "PENDING") === "PENDING" && (
                              <button
                                type="button"
                                onClick={() => void handleVerify(doc, "VERIFIED")}
                                title="Verify"
                                className="p-1.5 rounded hover:bg-[#E5E7EB]/60 hover:text-[#16A34A]"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDeleteDoc(doc) && (
                              <button
                                type="button"
                                onClick={() => setDeletingDoc(doc)}
                                title="Delete"
                                className="p-1.5 rounded hover:bg-red-50 hover:text-[#DC2626]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Shared Modals */}
      <DocumentUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        lockedEmployee={uploadLockedEmp}
        employees={employees}
        canUploadGlobal={isAdmin}
        defaultGlobal={uploadDefaultGlobal}
        defaultCategory={uploadDefaultCategory}
        defaultDocumentType={uploadDefaultType}
        defaultTitle={uploadDefaultTitle}
        onUploaded={(saved) => {
          setDocs((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
          void fetchDocuments();
        }}
      />

      <DocumentPreviewModal
        doc={previewDoc}
        ownerLabel={previewDoc ? getOwnerLabel(previewDoc) : undefined}
        canVerify={isAdmin}
        canDelete={previewDoc ? canDeleteDoc(previewDoc) : false}
        onClose={() => setPreviewDoc(null)}
        onVerify={handleVerify}
        onDelete={(doc) => setDeletingDoc(doc)}
      />

      <ConfirmDialog
        isOpen={!!deletingDoc}
        onClose={() => setDeletingDoc(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete document"
        description={
          deletingDoc
            ? `Permanently delete "${deletingDoc.title}" and its stored file?`
            : ""
        }
        confirmText="Delete"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={!!confirmVerifyAll}
        onClose={() => setConfirmVerifyAll(null)}
        onConfirm={() => void handleVerifyAllPending()}
        title="Verify all pending documents"
        description={
          confirmVerifyAll
            ? `Mark ${confirmVerifyAll.length} pending document${
                confirmVerifyAll.length === 1 ? "" : "s"
              } as Verified?`
            : ""
        }
        confirmText="Verify all"
        variant="primary"
        isLoading={verifyingAll}
      />
    </div>
  );
}

interface EmployeeFolderPaneProps {
  employee: Employee;
  departmentName: string;
  groupedDocs: Array<{
    meta: (typeof DOCUMENT_CATEGORIES)[number];
    docs: EmployeeDocument[];
  }>;
  totalDocs: number;
  missingMandatory: Array<{ category: DocumentCategory; code: string; label: string }>;
  pendingCount: number;
  canVerify: boolean;
  canUpload: boolean;
  canDeleteDoc: (doc: EmployeeDocument) => boolean;
  verifyingAll: boolean;
  onPreview: (doc: EmployeeDocument) => void;
  onVerify: (doc: EmployeeDocument, status: "VERIFIED" | "REJECTED") => void;
  onVerifyAll: () => void;
  onDelete: (doc: EmployeeDocument) => void;
  onUpload: (opts?: { category?: DocumentCategory; documentType?: string; title?: string }) => void;
}

function EmployeeFolderPane({
  employee,
  departmentName,
  groupedDocs,
  totalDocs,
  missingMandatory,
  pendingCount,
  canVerify,
  canUpload,
  canDeleteDoc,
  verifyingAll,
  onPreview,
  onVerify,
  onVerifyAll,
  onDelete,
  onUpload,
}: EmployeeFolderPaneProps) {
  const uploadedRequired = MANDATORY_CHECKLIST.length - missingMandatory.length;
  const pct = Math.round((uploadedRequired / MANDATORY_CHECKLIST.length) * 100);

  return (
    <div className="space-y-5 flex-1">
      {/* Folder header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar
            src={employee.avatar}
            name={`${employee.firstName} ${employee.lastName}`}
            size="sm"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#111312] truncate">
              {employee.firstName} {employee.lastName}
            </h2>
            <p className="text-xs text-[#6B7280] truncate tabular-nums">
              {employee.employeeCode}
              {departmentName ? ` · ${departmentName}` : ""} · {totalDocs}{" "}
              {totalDocs === 1 ? "file" : "files"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:block text-right">
            <p className="text-[11px] text-[#6B7280] tabular-nums">
              {uploadedRequired} of {MANDATORY_CHECKLIST.length} required
            </p>
            <div className="w-24 h-1 bg-[#E5E7EB] rounded-full mt-1 overflow-hidden">
              <div
                className="h-full bg-[#111312] rounded-full transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {canVerify && pendingCount > 0 && (
            <button
              type="button"
              disabled={verifyingAll}
              onClick={onVerifyAll}
              className="text-xs font-medium text-[#374151] hover:text-[#111312] underline underline-offset-4 disabled:opacity-50"
            >
              Verify all ({pendingCount})
            </button>
          )}

          {canUpload && (
            <button
              type="button"
              onClick={() => onUpload()}
              className="h-8 px-3 rounded-md border border-[#D1D5DB] bg-white text-xs font-medium text-[#111312] hover:bg-[#F9FAFB] inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload
            </button>
          )}
        </div>
      </div>

      {/* Category groups */}
      {groupedDocs.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <p className="text-xs text-[#6B7280]">No documents uploaded yet.</p>
          {canUpload && (
            <button
              type="button"
              onClick={() => onUpload()}
              className="text-xs font-medium text-[#111312] underline underline-offset-4"
            >
              Upload the first file
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {groupedDocs.map(({ meta, docs }) => (
            <section key={meta.id}>
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280] mb-1.5">
                {meta.label}
              </h3>
              <div className="border-t border-[#E5E7EB] divide-y divide-[#F3F4F6]">
                {docs.map((doc) => {
                  const real = hasRealFile(doc);
                  const subtype = getSubtypeLabel(doc.category, doc.documentType);
                  return (
                    <div
                      key={doc.id}
                      className="py-2.5 flex items-center justify-between gap-4 hover:bg-[#F9FAFB] px-2 -mx-2 rounded-md transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onPreview(doc)}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                      >
                        <FileText className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#111312] truncate">
                            {doc.title}
                          </p>
                          {subtype && subtype !== doc.title && (
                            <p className="text-[11px] text-[#6B7280] truncate">{subtype}</p>
                          )}
                        </div>
                      </button>

                      <div className="hidden md:flex items-center gap-6 text-[11px] text-[#6B7280] tabular-nums shrink-0">
                        <span className="w-28 text-right">
                          {shortFileFormat(doc.fileType || doc.originalFileName)} · {doc.fileSize}
                        </span>
                        <span className="w-20 text-right">{formatDate(doc.uploadDate)}</span>
                      </div>

                      <div className="w-20 shrink-0">
                        <StatusDot doc={doc} />
                      </div>

                      <div className="flex items-center gap-0.5 text-[#6B7280] shrink-0">
                        <button
                          type="button"
                          onClick={() => onPreview(doc)}
                          title="Preview"
                          className="p-1.5 rounded hover:bg-[#E5E7EB]/60 hover:text-[#111312]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {real && (
                          <a
                            href={getDownloadUrl(doc.r2Key!)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Download"
                            className="p-1.5 rounded hover:bg-[#E5E7EB]/60 hover:text-[#111312]"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {canVerify && real && (doc.status || "PENDING") === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => onVerify(doc, "VERIFIED")}
                            title="Verify"
                            className="p-1.5 rounded hover:bg-[#E5E7EB]/60 hover:text-[#16A34A]"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDeleteDoc(doc) && (
                          <button
                            type="button"
                            onClick={() => onDelete(doc)}
                            title="Delete"
                            className="p-1.5 rounded hover:bg-red-50 hover:text-[#DC2626]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Quiet missing-required footer */}
      {missingMandatory.length > 0 && (
        <div className="pt-4 border-t border-[#E5E7EB] flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[11px]">
          <span className="text-[#6B7280] font-medium">Missing required:</span>
          {missingMandatory.map((m) =>
            canUpload ? (
              <button
                key={m.code}
                type="button"
                onClick={() =>
                  onUpload({
                    category: m.category,
                    documentType: m.code,
                    title: m.label,
                  })
                }
                className="text-[#374151] hover:text-[#111312] underline decoration-[#D1D5DB] hover:decoration-[#111312] underline-offset-2"
              >
                {m.label}
              </button>
            ) : (
              <span key={m.code} className="text-[#6B7280]">
                {m.label}
              </span>
            )
          )}
        </div>
      )}
    </div>
  );
}
