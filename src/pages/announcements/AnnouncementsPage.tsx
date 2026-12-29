import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Megaphone,
  Plus,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
  Mail,
  Users,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Link2,
  RemoveFormatting,
  Paperclip,
  X,
  Eye,
  PenLine,
} from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { useToast } from "../../lib/toastContext";
import { useHrms } from "../../lib/hrmsContext";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { formatDate } from "../../lib/utils";

interface Announcement {
  id: string;
  title: string;
  body: string;
  category: string;
  targetAll?: boolean;
  targetDepartmentIds?: string[];
  targetEmployeeIds?: string[];
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  createdById: string;
  createdAt: string;
}

interface PendingAttachment {
  filename: string;
  contentType: string;
  contentBase64: string;
  size: number;
}

const CATEGORIES = ["General", "Holiday", "Policy", "Payroll", "Event", "IT", "Emergency"] as const;
const ACTIVE_STATUSES = new Set(["ACTIVE", "PROBATION", "NOTICE_PERIOD"]);
const MAX_ATTACHMENTS = 5;
const MAX_TOTAL_BYTES = 5 * 1024 * 1024; // 5 MB

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function AnnouncementsPage() {
  const toast = useToast();
  const { departments, employees } = useHrms();
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Modals
  const [showCompose, setShowCompose] = useState(false);
  const [selected, setSelected] = useState<Announcement | null>(null);

  // Composer state
  const [activeTab, setActiveTab] = useState<"compose" | "preview">("compose");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("General");
  const [bodyHtml, setBodyHtml] = useState("");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [targetAll, setTargetAll] = useState(true);
  const [selectedDeptIds, setSelectedDeptIds] = useState<string[]>([]);
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const savedRangeRef = useRef<Range | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeEmployees = useMemo(
    () =>
      employees.filter(
        (e) => ACTIVE_STATUSES.has(e.status) && Boolean(e.email && e.email.includes("@"))
      ),
    [employees]
  );

  const deptEmployees = useMemo(() => {
    if (selectedDeptIds.length === 0) return [];
    const set = new Set(selectedDeptIds);
    return activeEmployees.filter((e) => set.has(e.departmentId));
  }, [activeEmployees, selectedDeptIds]);

  const recipientCount = useMemo(() => {
    if (targetAll) return activeEmployees.length;
    if (selectedEmpIds.length > 0) return selectedEmpIds.length;
    return deptEmployees.length;
  }, [targetAll, activeEmployees.length, selectedEmpIds.length, deptEmployees.length]);

  const fetchAnnouncements = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<Announcement[]>("/announcements");
      setItems(Array.isArray(data) ? data : []);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load announcements");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  useEffect(() => {
    if (showCompose && activeTab === "compose" && editorRef.current) {
      if (editorRef.current.innerHTML !== bodyHtml) {
        editorRef.current.innerHTML = bodyHtml;
      }
    }
  }, [showCompose, activeTab]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          stripHtml(item.body).toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, searchQuery, categoryFilter]);

  const totalDelivered = useMemo(() => items.reduce((sum, i) => sum + i.sentCount, 0), [items]);
  const totalFailed = useMemo(() => items.reduce((sum, i) => sum + i.failedCount, 0), [items]);

  const execCmd = (command: string, value?: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false, value);
    setBodyHtml(editorRef.current.innerHTML);
  };

  const handleInsertLink = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    } else {
      savedRangeRef.current = null;
    }
    setLinkUrl("https://");
    setShowLinkModal(true);
  };

  const confirmInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    const url = linkUrl.trim();
    if (!url || url === "https://") {
      toast.warning("Please enter a valid URL.");
      return;
    }
    setShowLinkModal(false);
    if (editorRef.current) {
      editorRef.current.focus();
      const sel = window.getSelection();
      if (savedRangeRef.current && sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
      document.execCommand("createLink", false, url);
      setBodyHtml(editorRef.current.innerHTML);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    if (attachments.length + files.length > MAX_ATTACHMENTS) {
      toast.error(`You can attach up to ${MAX_ATTACHMENTS} files.`);
      return;
    }

    const currentBytes = attachments.reduce((s, a) => s + a.size, 0);
    const addedBytes = files.reduce((s, f) => s + f.size, 0);
    if (currentBytes + addedBytes > MAX_TOTAL_BYTES) {
      toast.error("Total attachment size must be under 5 MB.");
      return;
    }

    try {
      const converted = await Promise.all(
        files.map(async (f) => ({
          filename: f.name,
          contentType: f.type || "application/octet-stream",
          contentBase64: await fileToBase64(f),
          size: f.size,
        }))
      );
      setAttachments((prev) => [...prev, ...converted]);
    } catch (err: any) {
      toast.error(err?.message || "Failed to read attachment");
    }
  };

  const toggleDept = (deptId: string) => {
    setConfirming(false);
    setSelectedDeptIds((prev) => {
      const next = prev.includes(deptId) ? prev.filter((id) => id !== deptId) : [...prev, deptId];
      if (!next.includes(deptId)) {
        const allowed = new Set(next);
        setSelectedEmpIds((emps) =>
          emps.filter((eid) => {
            const emp = activeEmployees.find((e) => e.id === eid);
            return emp ? allowed.has(emp.departmentId) : false;
          })
        );
      }
      return next;
    });
  };

  const toggleEmp = (empId: string) => {
    setConfirming(false);
    setSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const resetForm = () => {
    setActiveTab("compose");
    setSubject("");
    setCategory("General");
    setBodyHtml("");
    if (editorRef.current) editorRef.current.innerHTML = "";
    setAttachments([]);
    setTargetAll(true);
    setSelectedDeptIds([]);
    setSelectedEmpIds([]);
    setConfirming(false);
    setShowCompose(false);
  };

  const handleSend = async () => {
    if (!subject.trim() || !stripHtml(bodyHtml)) {
      toast.error("Subject and mail body are required");
      return;
    }
    if (!targetAll && selectedDeptIds.length === 0 && selectedEmpIds.length === 0) {
      toast.error("Select at least one department or employee");
      return;
    }
    setSending(true);
    try {
      const created = await apiRequest<Announcement>("/announcements", {
        method: "POST",
        body: JSON.stringify({
          title: subject.trim(),
          category,
          body: bodyHtml,
          isHtml: true,
          attachments: attachments.map((a) => ({
            filename: a.filename,
            contentBase64: a.contentBase64,
            contentType: a.contentType,
          })),
          targetAll,
          targetDepartmentIds: targetAll ? [] : selectedDeptIds,
          targetEmployeeIds: targetAll ? [] : selectedEmpIds,
        }),
        timeoutMs: 60000,
      });
      setItems((prev) => [created, ...prev]);
      const msg = `Sent to ${created.sentCount}/${created.totalRecipients} employees${
        created.failedCount > 0 ? ` (${created.failedCount} failed)` : ""
      }`;
      if (created.failedCount > 0) {
        toast.info(msg);
      } else {
        toast.success(msg);
      }
      resetForm();
    } catch (err: any) {
      toast.error(err?.message || "Failed to send announcement");
    } finally {
      setSending(false);
    }
  };

  const getAudienceLabel = (item: Announcement) => {
    if (item.targetAll !== false) return "All Departments";
    const empCount = item.targetEmployeeIds?.length ?? 0;
    const deptCount = item.targetDepartmentIds?.length ?? 0;
    if (empCount > 0) return `${empCount} selected employee${empCount === 1 ? "" : "s"}`;
    if (deptCount > 0) {
      const names = (item.targetDepartmentIds || [])
        .map((id) => departments.find((d) => d.id === id)?.name)
        .filter(Boolean);
      return names.length > 0 ? names.join(", ") : `${deptCount} department(s)`;
    }
    return "Custom";
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B2430] tracking-tight">Announcements</h1>
          <p className="text-sm text-[#697586] mt-1">
            Compose rich email announcements with attachments for all employees, specific departments, or individuals.
          </p>
        </div>
        <Button onClick={() => setShowCompose(true)} className="shrink-0">
          <Plus className="w-4 h-4" />
          New Announcement
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DDE3EA] rounded-card p-4 flex items-center gap-3.5 shadow-subtle">
          <div className="w-10 h-10 rounded-xl bg-[#E0F2F1] text-[#1F8476] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#697586]">Total Sent</p>
            <p className="text-xl font-bold text-[#1B2430]">{items.length}</p>
          </div>
        </div>

        <div className="bg-white border border-[#DDE3EA] rounded-card p-4 flex items-center gap-3.5 shadow-subtle">
          <div className="w-10 h-10 rounded-xl bg-[#E6F4EA] text-[#188038] flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#697586]">Emails Delivered</p>
            <p className="text-xl font-bold text-[#1B2430]">{totalDelivered}</p>
          </div>
        </div>

        <div className="bg-white border border-[#DDE3EA] rounded-card p-4 flex items-center gap-3.5 shadow-subtle">
          <div className="w-10 h-10 rounded-xl bg-[#FCE8E6] text-[#C62828] flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#697586]">Delivery Failures</p>
            <p className="text-xl font-bold text-[#1B2430]">{totalFailed}</p>
          </div>
        </div>
      </div>

      {/* Filters + Table Card */}
      <div className="bg-white border border-[#DDE3EA] rounded-card shadow-subtle overflow-hidden">
        <div className="p-4 border-b border-[#DDE3EA] flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search announcements..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg text-[#1B2430] placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20 focus:border-[#1F8476]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg text-[#1B2430] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20 focus:border-[#1F8476]"
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#697586]">
            <Loader2 className="w-4 h-4 animate-spin text-[#1F8476]" />
            Loading announcements...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 text-center px-4">
            <div className="w-12 h-12 rounded-2xl bg-[#F7F9FB] text-[#697586] flex items-center justify-center mx-auto mb-3">
              <Megaphone className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-[#1B2430]">No announcements found</p>
            <p className="text-xs text-[#697586] mt-1">
              {items.length === 0
                ? 'Click "New Announcement" to send an email to employees.'
                : "Try adjusting your search or category filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[#697586] text-left">
                <tr>
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wider">Subject</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider">Category</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider">Audience</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider">Delivered</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider">Failed</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEEF2]">
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelected(item)}
                    className="hover:bg-[#F7F9FB] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3.5 font-medium text-[#1B2430]">{item.title}</td>
                    <td className="px-4 py-3.5">
                      <Badge variant="neutral">{item.category}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#697586] max-w-[200px] truncate">
                      {getAudienceLabel(item)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 text-[#188038] font-medium">
                        <CheckCircle2 className="w-4 h-4" />
                        {item.sentCount} / {item.totalRecipients}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {item.failedCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 text-[#C62828] font-medium">
                          <AlertCircle className="w-4 h-4" />
                          {item.failedCount}
                        </span>
                      ) : (
                        <span className="text-[#98A2B3]">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-[#697586] whitespace-nowrap">
                      {formatDate(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Compose Modal */}
      <Modal
        isOpen={showCompose}
        onClose={() => !sending && resetForm()}
        title="Compose Announcement Email"
      >
        <div className="space-y-4">
          {/* Compose / Preview tabs */}
          <div className="flex gap-1 p-1 bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab("compose")}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === "compose"
                  ? "bg-white text-[#1B2430] shadow-subtle"
                  : "text-[#697586] hover:text-[#1B2430]"
              }`}
            >
              <PenLine className="w-3.5 h-3.5" />
              Compose
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === "preview"
                  ? "bg-white text-[#1B2430] shadow-subtle"
                  : "text-[#697586] hover:text-[#1B2430]"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Preview Email
            </button>
          </div>

          {activeTab === "preview" ? (
            <div className="bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl p-4">
              <div className="bg-white border border-[#E6E8EC] rounded-xl p-5 space-y-3">
                <div className="text-[11px] font-bold tracking-wider uppercase text-[#1F8476]">
                  GA-HRMS • {category} Announcement
                </div>
                <h3 className="text-lg font-bold text-[#1B2430]">
                  {subject.trim() || "(No subject)"}
                </h3>
                <p className="text-sm text-[#4B5D6B]">Hello Employee Name,</p>
                <div
                  className="text-sm text-[#1F2937] leading-relaxed prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{
                    __html: bodyHtml || '<span style="color:#98A2B3;">(Empty mail body)</span>',
                  }}
                />
                {attachments.length > 0 && (
                  <div className="pt-3 border-t border-[#EAEEF2]">
                    <p className="text-[11px] font-semibold text-[#697586] mb-1.5">
                      Attachments ({attachments.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {attachments.map((att, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F7F9FB] border border-[#DDE3EA] text-xs text-[#1B2430]"
                        >
                          <Paperclip className="w-3 h-3 text-[#697586]" />
                          {att.filename}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#1B2430] mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Special Workday This Saturday"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDE3EA] rounded-lg text-[#1B2430] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20 focus:border-[#1F8476]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1B2430] mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDE3EA] rounded-lg text-[#1B2430] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20 focus:border-[#1F8476]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Audience Targeting */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#1B2430]">Recipients</label>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1F8476]">
                    <Users className="w-3.5 h-3.5" />
                    {recipientCount} recipient{recipientCount === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTargetAll(true);
                      setConfirming(false);
                    }}
                    className={`flex-1 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      targetAll
                        ? "bg-[#E0F2F1] border-[#1F8476] text-[#1F8476]"
                        : "bg-white border-[#DDE3EA] text-[#697586] hover:bg-[#F7F9FB]"
                    }`}
                  >
                    All Departments
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetAll(false);
                      setConfirming(false);
                    }}
                    className={`flex-1 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      !targetAll
                        ? "bg-[#E0F2F1] border-[#1F8476] text-[#1F8476]"
                        : "bg-white border-[#DDE3EA] text-[#697586] hover:bg-[#F7F9FB]"
                    }`}
                  >
                    Specific Dept / Employees
                  </button>
                </div>

                {!targetAll && (
                  <div className="space-y-3 bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg p-3">
                    <div>
                      <p className="text-[11px] font-semibold text-[#697586] uppercase tracking-wider mb-1.5">
                        Departments
                      </p>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                        {departments.map((d) => {
                          const active = selectedDeptIds.includes(d.id);
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => toggleDept(d.id)}
                              className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                                active
                                  ? "bg-[#1F8476] border-[#1F8476] text-white font-medium"
                                  : "bg-white border-[#DDE3EA] text-[#1B2430] hover:border-[#1F8476]/50"
                              }`}
                            >
                              {d.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {selectedDeptIds.length > 0 && (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <p className="text-[11px] font-semibold text-[#697586] uppercase tracking-wider">
                            Employees (optional — leave empty for all in selected dept)
                          </p>
                          {selectedEmpIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedEmpIds([])}
                              className="text-[11px] text-[#1F8476] font-medium hover:underline"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1 bg-white border border-[#DDE3EA] rounded-lg p-2">
                          {deptEmployees.length === 0 ? (
                            <p className="text-xs text-[#697586] py-2 text-center">
                              No active employees with email in selected department(s).
                            </p>
                          ) : (
                            deptEmployees.map((emp) => (
                              <label
                                key={emp.id}
                                className="flex items-center gap-2 px-2 py-1 rounded hover:bg-[#F7F9FB] cursor-pointer text-xs text-[#1B2430]"
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedEmpIds.includes(emp.id)}
                                  onChange={() => toggleEmp(emp.id)}
                                  className="rounded border-[#DDE3EA] text-[#1F8476] focus:ring-[#1F8476]"
                                />
                                <span className="font-medium">
                                  {emp.firstName} {emp.lastName}
                                </span>
                                <span className="text-[#697586] truncate">{emp.email}</span>
                              </label>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Rich Text Mail Body */}
              <div>
                <label className="block text-xs font-semibold text-[#1B2430] mb-1.5">
                  Mail Body
                </label>
                <div className="border border-[#DDE3EA] rounded-lg overflow-hidden bg-white focus-within:ring-2 focus-within:ring-[#1F8476]/20 focus-within:border-[#1F8476]">
                  <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 bg-[#F7F9FB] border-b border-[#DDE3EA]">
                    <button
                      type="button"
                      title="Bold"
                      onClick={() => execCmd("bold")}
                      className="p-1.5 rounded hover:bg-white text-[#1B2430]"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Italic"
                      onClick={() => execCmd("italic")}
                      className="p-1.5 rounded hover:bg-white text-[#1B2430]"
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Underline"
                      onClick={() => execCmd("underline")}
                      className="p-1.5 rounded hover:bg-white text-[#1B2430]"
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-px h-4 bg-[#DDE3EA] mx-1" />
                    <button
                      type="button"
                      title="Bullet list"
                      onClick={() => execCmd("insertUnorderedList")}
                      className="p-1.5 rounded hover:bg-white text-[#1B2430]"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Numbered list"
                      onClick={() => execCmd("insertOrderedList")}
                      className="p-1.5 rounded hover:bg-white text-[#1B2430]"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Insert link"
                      onClick={handleInsertLink}
                      className="p-1.5 rounded hover:bg-white text-[#1B2430]"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Clear formatting"
                      onClick={() => execCmd("removeFormat")}
                      className="p-1.5 rounded hover:bg-white text-[#697586]"
                    >
                      <RemoveFormatting className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div
                    ref={editorRef}
                    contentEditable
                    onInput={(e) => setBodyHtml((e.currentTarget as HTMLDivElement).innerHTML)}
                    className="min-h-[140px] max-h-[260px] overflow-y-auto px-3 py-2.5 text-sm text-[#1B2430] focus:outline-none leading-relaxed"
                    data-placeholder="Write your announcement email..."
                  />
                </div>
              </div>

              {/* Attachments */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#1B2430]">
                    Attachments <span className="font-normal text-[#697586]">(optional, max 5 files / 5 MB)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F8476] hover:underline"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    Attach Files
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    onChange={handleFilePick}
                    className="hidden"
                  />
                </div>
                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((att, idx) => (
                      <span
                        key={`${att.filename}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F9FB] border border-[#DDE3EA] text-xs text-[#1B2430]"
                      >
                        <Paperclip className="w-3 h-3 text-[#697586]" />
                        <span className="max-w-[160px] truncate">{att.filename}</span>
                        <span className="text-[#98A2B3]">({formatBytes(att.size)})</span>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[#697586] hover:text-[#C62828]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {confirming && (
            <div className="p-3 rounded-lg bg-[#FEF7E0] border border-[#E69F00]/30 text-xs text-[#7A4F01]">
              This will immediately send an email to{" "}
              <strong>
                {recipientCount} employee{recipientCount === 1 ? "" : "s"}
              </strong>
              {attachments.length > 0
                ? ` with ${attachments.length} attachment${attachments.length === 1 ? "" : "s"}`
                : ""}
              . Are you sure?
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={resetForm} disabled={sending}>
              Cancel
            </Button>
            {!confirming ? (
              <Button
                onClick={() => {
                  if (!subject.trim() || !stripHtml(bodyHtml)) {
                    toast.error("Please enter a subject and mail body");
                    return;
                  }
                  if (!targetAll && selectedDeptIds.length === 0) {
                    toast.error("Please select at least one department");
                    return;
                  }
                  setConfirming(true);
                }}
              >
                <Send className="w-4 h-4" />
                Continue to Send
              </Button>
            ) : (
              <Button onClick={handleSend} disabled={sending}>
                {sending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Confirm & Send
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </Modal>

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || "Announcement"}
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="neutral">{selected.category}</Badge>
                <span className="text-xs text-[#697586]">{getAudienceLabel(selected)}</span>
              </div>
              <span className="text-xs text-[#697586]">{formatDate(selected.createdAt)}</span>
            </div>
            <div
              className="text-sm text-[#1B2430] leading-relaxed bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg p-4 prose prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: selected.body }}
            />
            <div className="pt-2 flex flex-wrap gap-4 text-xs text-[#697586]">
              <span>
                Delivered: <strong className="text-[#188038]">{selected.sentCount}</strong> /{" "}
                {selected.totalRecipients}
              </span>
              <span>
                Failed:{" "}
                <strong className={selected.failedCount > 0 ? "text-[#C62828]" : "text-[#1B2430]"}>
                  {selected.failedCount}
                </strong>
              </span>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={showLinkModal}
        onClose={() => setShowLinkModal(false)}
        title="Insert Link"
        size="sm"
      >
        <form onSubmit={confirmInsertLink} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#1B2430]">URL</label>
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://example.com"
              autoFocus
              required
              className="w-full h-9 px-3 text-xs bg-white border border-[#DDE3EA] rounded-xl focus:outline-none focus:border-[#111312]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowLinkModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Insert Link
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
