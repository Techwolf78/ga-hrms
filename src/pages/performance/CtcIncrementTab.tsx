import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  TrendingUp,
  Calendar,
  Plus,
  CheckCircle2,
  Clock,
  Calculator,
  RotateCcw,
  FileText,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Undo2,
  Redo2,
  Eraser,
  Mail,
  Pencil,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { apiRequest, getAuthToken } from "../../lib/apiClient";
import { useToast } from "../../lib/toastContext";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { formatINR, solveGrossFromMonthlyCtc } from "../../lib/utils";
import { CtcCalculatorModal } from "../people/CtcCalculatorModal";

interface CtcRevisionItem {
  id: string;
  employeeId: string;
  cycleName: string;
  effectiveDate: string;
  previousMonthlyCtc: number;
  previousAnnualCtc: number;
  incrementPercent: number;
  newMonthlyCtc: number;
  newAnnualCtc: number;
  status: "SCHEDULED" | "APPLIED";
  remarks?: string | null;
  keyResponsibilities?: string | null;
  previousDesignation?: string | null;
  newDesignation?: string | null;
  newDesignationId?: string | null;
  approvedBy?: string | null;
  createdAt: string;
}

export function CtcIncrementTab() {
  const { employees, designations, departments, refreshAll } = useHrms() as any;
  const { success, error: showError } = useToast();

  const [revisions, setRevisions] = useState<CtcRevisionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const defaultEffective = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}-01`;

  const [employeeId, setEmployeeId] = useState("");
  const [cycleName, setCycleName] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const [effectiveMonth, setEffectiveMonth] = useState(defaultEffective.slice(0, 7));
  const [incrementPercent, setIncrementPercent] = useState<number>(10);
  const [newDesignationId, setNewDesignationId] = useState("");
  const [desSearch, setDesSearch] = useState("");
  const [desOpen, setDesOpen] = useState(false);
  const [addingDes, setAddingDes] = useState(false);
  const desRef = useRef<HTMLDivElement>(null);

  const [editingRev, setEditingRev] = useState<CtcRevisionItem | null>(null);
  const [editPercent, setEditPercent] = useState<number>(10);
  const [editEffectiveDate, setEditEffectiveDate] = useState("");
  const [editDesignationId, setEditDesignationId] = useState("");
  const [editRemarks, setEditRemarks] = useState("");
  const [editKeyResp, setEditKeyResp] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const openEditModal = (r: CtcRevisionItem) => {
    setEditingRev(r);
    setEditPercent(r.incrementPercent);
    setEditEffectiveDate(r.effectiveDate);
    setEditDesignationId(r.newDesignationId || "");
    setEditRemarks(r.remarks || "");
    setEditKeyResp(r.keyResponsibilities || "");
  };

  const handleSaveEdit = async () => {
    if (!editingRev) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/appraisals/ctc-revisions/${editingRev.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          incrementPercent: Number(editPercent),
          effectiveDate: editEffectiveDate,
          newDesignationId: editDesignationId || null,
          remarks: editRemarks,
          keyResponsibilities: editKeyResp,
        }),
      });
      success("CTC revision updated — letter reflects changes immediately!");
      setEditingRev(null);
      await loadRevisions();
      if (refreshAll) await refreshAll();
    } catch (err: any) {
      showError(err?.message || "Failed to update CTC revision");
    } finally {
      setSavingEdit(false);
    }
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (desRef.current && !desRef.current.contains(e.target as Node)) {
        setDesOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleQuickAddDesignation = async (title: string) => {
    const clean = title.trim();
    if (!clean) return;
    setAddingDes(true);
    try {
      const nextNum = (designations?.length ?? 0) + 1;
      const code = `DES-${String(nextNum).padStart(3, "0")}-${Math.floor(10 + Math.random() * 90)}`;
      const deptId = selectedEmp?.departmentId || departments?.[0]?.id;
      if (!deptId) {
        showError("No department available. Please create a department first.");
        setAddingDes(false);
        return;
      }
      const res = await apiRequest<{ success: boolean; data: { id: string; title: string } }>(
        "/organization/designations",
        {
          method: "POST",
          body: JSON.stringify({
            title: clean,
            code,
            departmentId: deptId,
            level: "Standard",
            minCtc: 0,
            maxCtc: 0,
          }),
        }
      );
      await refreshAll?.();
      if (res?.data?.id) {
        setNewDesignationId(res.data.id);
      }
      setDesSearch("");
      setDesOpen(false);
      success(`Designation "${clean}" added`);
    } catch (err: any) {
      showError(err?.message || "Failed to add designation");
    } finally {
      setAddingDes(false);
    }
  };
  const [keyResponsibilities, setKeyResponsibilities] = useState("");
  const editorRef = useRef<HTMLDivElement>(null);
  const [remarks, setRemarks] = useState("");
  const [calcOpen, setCalcOpen] = useState(false);
  const [mailPreviewRev, setMailPreviewRev] = useState<CtcRevisionItem | null>(null);
  const [mailSubject, setMailSubject] = useState("");
  const [mailBody, setMailBody] = useState("");

  const loadRevisions = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<CtcRevisionItem[]>("/appraisals/ctc-revisions");
      setRevisions(Array.isArray(data) ? data : []);
    } catch {
      setRevisions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRevisions();
  }, []);

  const selectedEmp = employees.find((e: any) => e.id === employeeId);
  const prevMonthly = selectedEmp?.monthlyCtc || 0;
  const previewNewMonthly = Math.round(prevMonthly * (1 + (Number(incrementPercent) || 0) / 100));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      showError("Please select an employee");
      return;
    }
    setSaving(true);
    try {
      const effectiveDate = `${effectiveMonth}-01`;
      const [cy, cm] = cycleName.split("-").map(Number);
      const formattedCycle =
        cy && cm
          ? new Date(cy, cm - 1, 1).toLocaleString("en-US", { month: "short", year: "numeric" })
          : cycleName.trim() || "Ad-hoc";
      await apiRequest("/appraisals/ctc-revisions", {
        method: "POST",
        body: JSON.stringify({
          employeeId,
          cycleName: formattedCycle,
          effectiveDate,
          incrementPercent: Number(incrementPercent) || 0,
          newDesignationId: newDesignationId || undefined,
          keyResponsibilities: keyResponsibilities.trim() || undefined,
          remarks: remarks.trim() || undefined,
        }),
      });
      success(`CTC increment saved (effective ${effectiveDate})`);
      setRemarks("");
      setKeyResponsibilities("");
      if (editorRef.current) editorRef.current.innerHTML = "";
      await loadRevisions();
      await refreshAll?.();
    } catch (err: any) {
      showError(err?.message || "Failed to save CTC increment");
    } finally {
      setSaving(false);
    }
  };

  const handleViewLetter = async (r: CtcRevisionItem) => {
    try {
      const base = (import.meta.env.VITE_API_URL || "http://localhost:4000/api").replace(/\/+$/, "");
      const token = getAuthToken();
      const res = await fetch(`${base}/appraisals/ctc-revisions/${r.id}/letter`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to load Increment Letter PDF");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      showError(err?.message || "Failed to open Increment Letter");
    }
  };

  const [sendingMailId, setSendingMailId] = useState<string | null>(null);
  const [undoRevision, setUndoRevision] = useState<CtcRevisionItem | null>(null);
  const [isUndoingRevision, setIsUndoingRevision] = useState(false);

  const handleSendMail = async (
    r: CtcRevisionItem,
    overrides?: { subject?: string; body?: string }
  ) => {
    setSendingMailId(r.id);
    try {
      const res = await apiRequest<{ ok: boolean; sentTo: string }>(
        `/appraisals/ctc-revisions/${r.id}/send-email`,
        {
          method: "POST",
          body: JSON.stringify({
            subject: overrides?.subject,
            body: overrides?.body,
          }),
        }
      );
      success(`Increment letter sent to ${res.sentTo}`);
    } catch (err: any) {
      showError(err?.message || "Failed to send increment letter email");
    } finally {
      setSendingMailId(null);
    }
  };

  const handleUndo = (r: CtcRevisionItem) => {
    setUndoRevision(r);
  };

  const confirmUndo = async () => {
    if (!undoRevision) return;
    setIsUndoingRevision(true);
    try {
      await apiRequest(`/appraisals/ctc-revisions/${undoRevision.id}`, { method: "DELETE" });
      success("CTC revision undone");
      setUndoRevision(null);
      await loadRevisions();
      await refreshAll?.();
    } catch (err: any) {
      showError(err?.message || "Failed to undo CTC revision");
    } finally {
      setIsUndoingRevision(false);
    }
  };

  const latestByEmployee = Object.values(
    revisions.reduce<Record<string, CtcRevisionItem>>((acc, r) => {
      if (!acc[r.employeeId]) acc[r.employeeId] = r;
      return acc;
    }, {})
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#DDE3EA] p-4 sm:p-5 shadow-[0_2px_16px_rgba(3,45,66,0.03)]">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-5 h-5 text-emerald-600" />
          <div>
            <h2 className="text-base font-bold text-[#111312]">Grant CTC Increment</h2>
            <p className="text-xs text-[#697586]">
              Percentage applies directly on Monthly CTC. Choose the 1st of any month for effective date.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs">
          <div className="md:col-span-2">
            <label className="block font-semibold text-[#111312] mb-1">Employee *</label>
            <select
              required
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-xs bg-white"
            >
              <option value="">Select Employee...</option>
              {employees.map((e: any) => (
                <option key={e.id} value={e.id}>
                  {e.firstName} {e.lastName} ({e.employeeCode}) — {formatINR(e.monthlyCtc)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#111312] mb-1">Cycle (Month)</label>
            <input
              type="month"
              value={cycleName}
              onChange={(e) => setCycleName(e.target.value)}
              className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#111312] mb-1">Effective From (1st of Month)</label>
            <input
              type="month"
              required
              value={effectiveMonth}
              onChange={(e) => setEffectiveMonth(e.target.value)}
              className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#111312] mb-1">Increment %</label>
            <input
              type="number"
              step="0.5"
              required
              value={incrementPercent}
              onChange={(e) => setIncrementPercent(Number(e.target.value))}
              className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-xs font-mono"
            />
          </div>

          <div className="md:col-span-1 relative" ref={desRef}>
            <label className="block font-semibold text-[#111312] mb-1">New Designation (Optional)</label>
            <button
              type="button"
              onClick={() => setDesOpen((o) => !o)}
              className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-xs bg-white text-left flex items-center justify-between"
            >
              <span className="truncate">
                {newDesignationId
                  ? (designations ?? []).find((d: any) => d.id === newDesignationId)?.title || "Keep Current Designation"
                  : "Keep Current Designation"}
              </span>
              <span className="text-[#697586] ml-2">▾</span>
            </button>

            {desOpen && (
              <div className="absolute z-30 mt-1 w-full rounded-xl border border-[#DDE3EA] bg-white shadow-lg overflow-hidden">
                <div className="p-2 border-b border-[#DDE3EA]">
                  <input
                    type="text"
                    value={desSearch}
                    onChange={(e) => setDesSearch(e.target.value)}
                    placeholder="Search or type new designation..."
                    autoFocus
                    className="w-full rounded-lg border border-[#DDE3EA] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#032D42]"
                  />
                </div>
                <div className="max-h-52 overflow-y-auto py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setNewDesignationId("");
                      setDesOpen(false);
                      setDesSearch("");
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 ${
                      !newDesignationId ? "font-semibold bg-gray-50 text-[#032D42]" : "text-[#111312]"
                    }`}
                  >
                    Keep Current Designation
                  </button>
                  {(designations ?? [])
                    .filter((d: any) =>
                      !desSearch.trim() ||
                      String(d.title || "").toLowerCase().includes(desSearch.trim().toLowerCase())
                    )
                    .map((d: any) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setNewDesignationId(d.id);
                          setDesOpen(false);
                          setDesSearch("");
                        }}
                        className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 ${
                          newDesignationId === d.id ? "font-semibold bg-sky-50 text-[#032D42]" : "text-[#111312]"
                        }`}
                      >
                        {d.title}
                      </button>
                    ))}
                </div>
                {desSearch.trim() &&
                  !(designations ?? []).some(
                    (d: any) => String(d.title || "").toLowerCase() === desSearch.trim().toLowerCase()
                  ) && (
                    <div className="p-2 border-t border-[#DDE3EA] bg-gray-50">
                      <button
                        type="button"
                        disabled={addingDes}
                        onClick={() => handleQuickAddDesignation(desSearch)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#032D42] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {addingDes ? "Adding..." : `Add "${desSearch.trim()}"`}
                      </button>
                    </div>
                  )}
              </div>
            )}
          </div>

          <div className="md:col-span-1">
            <label className="block font-semibold text-[#111312] mb-1">Remarks (Optional)</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Annual appraisal / promotion / retention..."
              className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-xs"
            />
          </div>

          <div className="md:col-span-1 text-xs bg-[#F7F9FB] rounded-xl px-3 py-2 border border-[#DDE3EA]">
            <span className="text-[#697586] block">Current Monthly CTC</span>
            <span className="font-bold text-[#111312] font-mono">{formatINR(prevMonthly)}</span>
          </div>

          <div className="md:col-span-1 text-xs bg-[#F7F9FB] rounded-xl px-3 py-2 border border-[#DDE3EA] flex items-center justify-between gap-2">
            <div>
              <span className="text-[#697586] block">New Monthly CTC</span>
              <span className="font-bold text-emerald-700 font-mono">{formatINR(previewNewMonthly)}</span>
            </div>
            <button
              type="button"
              onClick={() => setCalcOpen(true)}
              disabled={previewNewMonthly <= 0}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#DDE3EA] bg-white hover:bg-gray-50 text-[11px] font-semibold text-[#111312] disabled:opacity-40"
              title="View CTC Breakdown"
            >
              <Calculator className="w-3 h-3" />
              Breakdown
            </button>
          </div>

          <div>
            <Button type="submit" size="sm" disabled={saving} className="w-full gap-1.5">
              <Plus className="w-4 h-4" />
              {saving ? "Saving..." : "Apply Increment"}
            </Button>
          </div>
          <div className="md:col-span-5">
            <label className="block font-semibold text-[#111312] mb-1">
              Key Responsibilities (Optional)
            </label>
            <div className="rounded-xl border border-[#DDE3EA] overflow-hidden bg-white">
              <div className="flex flex-wrap items-center gap-1 px-2.5 py-1.5 bg-[#F7F9FB] border-b border-[#DDE3EA]">
                {[
                  { cmd: "undo", icon: <Undo2 className="w-3.5 h-3.5" />, title: "Undo" },
                  { cmd: "redo", icon: <Redo2 className="w-3.5 h-3.5" />, title: "Redo" },
                  { cmd: "bold", icon: <Bold className="w-3.5 h-3.5" />, title: "Bold" },
                  { cmd: "italic", icon: <Italic className="w-3.5 h-3.5" />, title: "Italic" },
                  { cmd: "underline", icon: <Underline className="w-3.5 h-3.5" />, title: "Underline" },
                  { cmd: "insertUnorderedList", icon: <List className="w-3.5 h-3.5" />, title: "Bullet List" },
                  { cmd: "insertOrderedList", icon: <ListOrdered className="w-3.5 h-3.5" />, title: "Numbered List" },
                  { cmd: "removeFormat", icon: <Eraser className="w-3.5 h-3.5" />, title: "Clear Formatting" },
                ].map((btn) => (
                  <button
                    key={btn.cmd}
                    type="button"
                    title={btn.title}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      document.execCommand(btn.cmd, false);
                      if (editorRef.current) setKeyResponsibilities(editorRef.current.innerHTML);
                    }}
                    className="p-1.5 rounded-lg hover:bg-white hover:shadow-xs text-[#4B5D6B] hover:text-[#111312] transition-colors"
                  >
                    {btn.icon}
                  </button>
                ))}
              </div>
              <div
                ref={editorRef}
                contentEditable
                onInput={(e) => setKeyResponsibilities(e.currentTarget.innerHTML)}
                className="min-h-[100px] max-h-[220px] overflow-y-auto px-3 py-2 text-xs text-[#111312] focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                data-placeholder="Type or format Key Responsibilities here..."
              />
            </div>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#EDF1F6] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#111312]">CTC Revision History</h3>
          <span className="text-xs text-[#697586]">{revisions.length} record(s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F7F9FB] border-b border-[#EDF1F6] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Cycle</th>
                <th className="py-3 px-4">Effective Date</th>
                <th className="py-3 px-4">Previous CTC</th>
                <th className="py-3 px-4">Increment %</th>
                <th className="py-3 px-4">New CTC</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF1F6]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#697586]">Loading revisions...</td>
                </tr>
              ) : revisions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#697586]">
                    No CTC revisions recorded yet.
                  </td>
                </tr>
              ) : (
                revisions.map((r) => {
                  const emp = employees.find((e: any) => e.id === r.employeeId);
                  const isLatest = latestByEmployee.some((l) => l.id === r.id);
                  return (
                    <tr key={r.id} className="hover:bg-[#F7F9FB]">
                      <td className="py-3 px-4 font-semibold text-[#111312]">
                        {emp ? `${emp.firstName} ${emp.lastName} (${emp.employeeCode})` : r.employeeId}
                      </td>
                      <td className="py-3 px-4 text-[#4B5D6B]">{r.cycleName}</td>
                      <td className="py-3 px-4 font-mono text-[#4B5D6B]">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {r.effectiveDate}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#697586]">{formatINR(r.previousMonthlyCtc)}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-emerald-700">+{r.incrementPercent}%</td>
                      <td className="py-3 px-4 font-mono font-bold text-[#111312]">{formatINR(r.newMonthlyCtc)}</td>
                      <td className="py-3 px-4">
                        {r.status === "APPLIED" ? (
                          <Badge variant="success" size="sm" className="gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            Applied
                          </Badge>
                        ) : (
                          <Badge variant="warning" size="sm" className="gap-1">
                            <Clock className="w-3 h-3" />
                            Scheduled
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700"
                            title="Edit Increment %, Designation, Date, Remarks, or Responsibilities"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleViewLetter(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DDE3EA] bg-white hover:bg-gray-50 text-[11px] font-semibold text-[#111312]"
                            title="View / Download Increment Letter PDF"
                          >
                            <FileText className="w-3 h-3" />
                            Letter
                          </button>
                          <button
                            type="button"
                            disabled={sendingMailId === r.id}
                            onClick={() => {
                              const empObj = employees.find((e: any) => e.id === r.employeeId);
                              const name = empObj ? `${empObj.firstName} ${empObj.lastName}`.trim() : "Employee";
                              setMailSubject(`Hearty Congratulations on Your Appraisal & Increment (${r.cycleName})`);
                              setMailBody(
                                `Congratulations, ${name}!\n\n` +
                                `We would like to convey our hearty congratulations for your hard work, dedication, and valuable contributions towards Gryphon Academy's objectives.\n\n` +
                                `It is our pleasure to announce an increment of ${r.incrementPercent}% on your current CTC, effective from ${r.effectiveDate}. Your revised Annual CTC is ₹${Math.round(r.newAnnualCtc).toLocaleString("en-IN")}/-.\n\n` +
                                `Please find your official Appraisal & Increment Letter attached with this email.`
                              );
                              setMailPreviewRev(r);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[11px] font-semibold text-sky-700 disabled:opacity-50"
                            title="Preview & Send Increment Letter via Email"
                          >
                            <Mail className="w-3 h-3" />
                            {sendingMailId === r.id ? "Sending..." : "Send Mail"}
                          </button>
                          <button
                            type="button"
                            disabled={sendingMailId === r.id}
                            onClick={() => {
                              const empObj = employees.find((e: any) => e.id === r.employeeId);
                              const name = empObj ? `${empObj.firstName} ${empObj.lastName}`.trim() : "Employee";
                              setMailSubject(`Appraisal & Increment Letter (${r.cycleName}) — Updated Structure`);
                              setMailBody(
                                `Dear ${name},\n\n` +
                                `Please find attached the revised version of your official Appraisal & Increment Letter (${r.cycleName}), effective from ${r.effectiveDate}.\n\n` +
                                `We have updated the compensation annexure to a clearer, standardized breakup format. Your revised Annual CTC (₹${Math.round(r.newAnnualCtc).toLocaleString("en-IN")}/-) and increment percentage (${r.incrementPercent}%) remain completely unchanged.\n\n` +
                                `Kindly disregard the earlier copy and keep this revised letter for your records.`
                              );
                              setMailPreviewRev(r);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11px] font-bold text-amber-800 disabled:opacity-50"
                            title="Send Revised Appraisal Letter (Temporary)"
                          >
                            <Mail className="w-3 h-3" />
                            REV
                          </button>
                          <button
                            type="button"
                            disabled={!isLatest}
                            onClick={() => handleUndo(r)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                              isLatest
                                ? "border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700"
                                : "border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed"
                            }`}
                            title={
                              isLatest
                                ? "Undo Increment"
                                : "Undo the latest revision for this employee first"
                            }
                          >
                            <RotateCcw className="w-3 h-3" />
                            Undo
                          </button>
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
      <CtcCalculatorModal
        isOpen={calcOpen}
        onClose={() => setCalcOpen(false)}
        initialGross={solveGrossFromMonthlyCtc(previewNewMonthly)}
      />

      {/* Email Preview Modal */}
      {mailPreviewRev && (() => {
        const emp = employees.find((e: any) => e.id === mailPreviewRev.employeeId);
        const empName = emp ? `${emp.firstName} ${emp.lastName}` : "Employee";
        const empEmail = emp?.email || "—";
        const pdfName = `Increment-Letter-${emp?.employeeCode || mailPreviewRev.employeeId}-${mailPreviewRev.effectiveDate}.pdf`;
        return createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-[1px] p-4"
            onClick={() => setMailPreviewRev(null)}
          >
            <div
              className="w-full max-w-xl bg-white rounded-2xl border border-[#DDE3EA] shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 bg-[#F7F9FB] border-b border-[#DDE3EA] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-sky-700" />
                  <h3 className="text-sm font-bold text-[#111312]">
                    Email Preview — Increment Letter
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMailPreviewRev(null)}
                  className="text-xs font-semibold text-[#697586] hover:text-[#111312] px-2 py-1 rounded-lg hover:bg-white"
                >
                  Close
                </button>
              </div>

              <div className="p-5 space-y-3 text-xs">
                <div className="space-y-1.5 bg-[#F7F9FB] rounded-xl p-3 border border-[#DDE3EA]">
                  <div className="flex gap-2">
                    <span className="font-semibold text-[#697586] w-16 shrink-0">To:</span>
                    <span className="text-[#111312] font-medium">{empName} &lt;{empEmail}&gt;</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="font-semibold text-[#697586] w-16 shrink-0">Subject:</label>
                    <input
                      type="text"
                      value={mailSubject}
                      onChange={(e) => setMailSubject(e.target.value)}
                      className="w-full rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111312] focus:outline-none focus:ring-2 focus:ring-sky-200"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#697586] mb-1">Message Body</label>
                  <textarea
                    rows={8}
                    value={mailBody}
                    onChange={(e) => setMailBody(e.target.value)}
                    className="w-full rounded-xl border border-[#DDE3EA] bg-white p-3 text-xs text-[#1f2937] leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-200 resize-y"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB]">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="font-medium text-[#111312] truncate">{pdfName}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleViewLetter(mailPreviewRev)}
                    className="shrink-0 px-2.5 py-1 rounded-lg border border-[#DDE3EA] bg-white hover:bg-gray-50 text-[11px] font-semibold text-[#111312]"
                  >
                    Preview PDF
                  </button>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-[#F7F9FB] border-t border-[#DDE3EA] flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMailPreviewRev(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={sendingMailId === mailPreviewRev.id}
                  onClick={async () => {
                    const target = mailPreviewRev;
                    await handleSendMail(target, {
                      subject: mailSubject,
                      body: mailBody,
                    });
                    setMailPreviewRev(null);
                  }}
                  className="gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {sendingMailId === mailPreviewRev.id ? "Sending..." : "Confirm & Send Email"}
                </Button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Edit CTC Revision Modal */}
      {editingRev && (() => {
        const emp = employees.find((e: any) => e.id === editingRev.employeeId);
        const empName = emp ? `${emp.firstName} ${emp.lastName} (${emp.employeeCode})` : editingRev.employeeId;
        const previewMonthly = Math.round(editingRev.previousMonthlyCtc * (1 + (Number(editPercent) || 0) / 100));
        return createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-[1px] p-4"
            onClick={() => setEditingRev(null)}
          >
            <div
              className="w-full max-w-lg bg-white rounded-2xl border border-[#DDE3EA] shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-[#DDE3EA] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#111312]">Edit CTC Revision</h3>
                  <p className="text-[11px] text-[#697586] mt-0.5">{empName} • {editingRev.cycleName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingRev(null)}
                  className="text-xs font-semibold text-[#697586] hover:text-[#111312]"
                >
                  Close
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#697586] mb-1">Increment %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editPercent}
                      onChange={(e) => setEditPercent(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-2 text-xs font-semibold text-[#111312] focus:outline-none focus:ring-2 focus:ring-emerald-200"
                    />
                    <p className="text-[10px] text-[#697586] mt-1">
                      {formatINR(editingRev.previousMonthlyCtc)} → <strong className="text-[#111312]">{formatINR(previewMonthly)}</strong>/mo
                    </p>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#697586] mb-1">Effective Date</label>
                    <input
                      type="date"
                      value={editEffectiveDate}
                      onChange={(e) => setEditEffectiveDate(e.target.value)}
                      className="w-full rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-2 text-xs font-semibold text-[#111312] focus:outline-none focus:ring-2 focus:ring-emerald-200"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#697586] mb-1">New Designation</label>
                  <select
                    value={editDesignationId}
                    onChange={(e) => setEditDesignationId(e.target.value)}
                    className="w-full rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-2 text-xs font-semibold text-[#111312] focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  >
                    <option value="">Keep Current ({editingRev.previousDesignation || emp?.designation?.title || "Current"})</option>
                    {(designations || []).map((d: any) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#697586] mb-1">Remarks (Optional)</label>
                  <input
                    type="text"
                    value={editRemarks}
                    onChange={(e) => setEditRemarks(e.target.value)}
                    placeholder="Annual appraisal / promotion / retention..."
                    className="w-full rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-2 text-xs text-[#111312] focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#697586] mb-1">Key Responsibilities (Optional)</label>
                  <textarea
                    rows={4}
                    value={editKeyResp}
                    onChange={(e) => setEditKeyResp(e.target.value)}
                    className="w-full rounded-lg border border-[#DDE3EA] bg-white p-2.5 text-xs text-[#111312] focus:outline-none focus:ring-2 focus:ring-emerald-200 resize-y"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 bg-[#F7F9FB] border-t border-[#DDE3EA] flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingRev(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingEdit}
                  onClick={handleSaveEdit}
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}
      <ConfirmDialog
        isOpen={Boolean(undoRevision)}
        onClose={() => setUndoRevision(null)}
        onConfirm={confirmUndo}
        title="Undo CTC Revision"
        description={`Undo ${undoRevision?.incrementPercent ?? ""}% increment (${undoRevision?.cycleName || ""})?`}
        confirmText="Undo Increment"
        variant="danger"
        isLoading={isUndoingRevision}
      />
    </div>
  );
}
