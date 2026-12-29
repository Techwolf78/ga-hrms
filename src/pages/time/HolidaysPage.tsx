import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  MapPin,
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowUpDown,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { apiRequest } from "../../lib/apiClient";
import { useToast } from "../../lib/toastContext";
import { formatDate } from "../../lib/utils";
import { Holiday, HolidayStatus } from "../../types/hrms";
import {
  getDayOfWeek,
  getHolidayYear,
  isHolidayApplicableToEmployee,
  isHolidayPublished,
} from "../../lib/holidayUtils";

type SortField = "date" | "name";
type SortOrder = "asc" | "desc";

export function HolidaysPage() {
  const { holidays, branches, employees, addHoliday, refreshCoreData } = useHrms() as any;
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

  const currentEmployee = useMemo(
    () =>
      employees.find(
        (e: any) => e.id === user?.employeeId || (user?.email && e.email === user.email)
      ) ?? null,
    [employees, user]
  );

  // Filters & sorting
  const currentYear = new Date().getFullYear();
  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear - 1, currentYear, currentYear + 1]);
    holidays.forEach((h: Holiday) => years.add(getHolidayYear(h)));
    return Array.from(years).sort((a, b) => a - b);
  }, [holidays, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [searchQuery, setSearchQuery] = useState("");
  const [classificationFilter, setClassificationFilter] = useState<"ALL" | "PUBLIC" | "OPTIONAL" | "EL_DEDUCTION">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | HolidayStatus>("ALL");
  const [locationFilter, setLocationFilter] = useState<string>("ALL");
  const [sortField, setSortField] = useState<SortField>("date");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"SINGLE" | "RANGE" | "BULK">("SINGLE");
  const [bulkJson, setBulkJson] = useState("");
  const [bulkError, setBulkError] = useState("");
  const [editingHoliday, setEditingHoliday] = useState<Holiday | null>(null);
  const [formName, setFormName] = useState("");
  const [formDate, setFormDate] = useState("");
  const [formClassType, setFormClassType] = useState<"PUBLIC" | "OPTIONAL" | "EL_DEDUCTION">("PUBLIC");
  const [formStatus, setFormStatus] = useState<HolidayStatus>("PUBLISHED");
  const [formBranchIds, setFormBranchIds] = useState<string[]>([]);

  // Range / Multi-Day holiday state
  const [rangeFromDate, setRangeFromDate] = useState("");
  const [rangeToDate, setRangeToDate] = useState("");
  const [rangeDayModes, setRangeDayModes] = useState<Record<string, "PUBLIC" | "OPTIONAL" | "EL_DEDUCTION">>({});
  const [rangeSubmitting, setRangeSubmitting] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [confirmUndoHoliday, setConfirmUndoHoliday] = useState<Holiday | null>(null);
  const [confirmDeleteHoliday, setConfirmDeleteHoliday] = useState<Holiday | null>(null);
  const [isDeletingHoliday, setIsDeletingHoliday] = useState(false);
  const [lastElBanner, setLastElBanner] = useState<{ ids: string[]; label: string } | null>(null);

  const rangeDates = useMemo(() => {
    if (!rangeFromDate || !rangeToDate || rangeToDate < rangeFromDate) return [];
    const list: string[] = [];
    const start = new Date(`${rangeFromDate}T00:00:00Z`);
    const end = new Date(`${rangeToDate}T00:00:00Z`);
    let count = 0;
    for (let d = new Date(start); d <= end && count < 31; d.setUTCDate(d.getUTCDate() + 1)) {
      list.push(d.toISOString().slice(0, 10));
      count++;
    }
    return list;
  }, [rangeFromDate, rangeToDate]);

  const visibleHolidays = useMemo(() => {
    return holidays
      .filter((h: Holiday) => {
        if (getHolidayYear(h) !== selectedYear) return false;

        // Role & location visibility
        if (!isAdmin) {
          if (!isHolidayApplicableToEmployee(h, currentEmployee)) return false;
        } else {
          if (statusFilter !== "ALL") {
            const st: HolidayStatus = h.status ?? "PUBLISHED";
            if (st !== statusFilter) return false;
          }
          if (locationFilter !== "ALL") {
            const hBranches =
              h.applicableBranchIds ??
              (h as { applicableBranches?: string[] }).applicableBranches ??
              [];
            if (!hBranches.includes(locationFilter)) return false;
          }
        }

        if (classificationFilter === "PUBLIC" && (h.isOptional || h.deductEl)) return false;
        if (classificationFilter === "OPTIONAL" && (!h.isOptional || h.deductEl)) return false;
        if (classificationFilter === "EL_DEDUCTION" && !h.deductEl) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (!h.name.toLowerCase().includes(q) && !h.day.toLowerCase().includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const cmp =
          sortField === "date"
            ? a.date.localeCompare(b.date)
            : a.name.localeCompare(b.name);
        return sortOrder === "asc" ? cmp : -cmp;
      });
  }, [
    holidays,
    selectedYear,
    isAdmin,
    currentEmployee,
    statusFilter,
    locationFilter,
    classificationFilter,
    searchQuery,
    sortField,
    sortOrder,
  ]);

  const yearSummary = useMemo(() => {
    const list = holidays.filter((h: Holiday) => {
      if (getHolidayYear(h) !== selectedYear) return false;
      if (!isAdmin && !isHolidayApplicableToEmployee(h, currentEmployee)) return false;
      return true;
    });
    const compulsory = list.filter((h) => !h.isOptional && !h.deductEl).length;
    const optional = list.filter((h) => h.isOptional && !h.deductEl).length;
    const elDays = list.filter((h) => Boolean(h.deductEl)).length;
    return { compulsory, optional, elDays, total: list.length };
  }, [holidays, selectedYear, isAdmin, currentEmployee]);

  const openCreateModal = () => {
    setEditingHoliday(null);
    setModalMode("SINGLE");
    setBulkJson("");
    setBulkError("");
    setFormName("");
    setFormDate("");
    setRangeFromDate("");
    setRangeToDate("");
    setRangeDayModes({});
    setFormClassType("PUBLIC");
    setFormStatus("PUBLISHED");
    setFormBranchIds(branches.map((b: any) => b.id));
    setIsModalOpen(true);
  };

  const handleBulkFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setBulkJson(String(ev.target?.result || ""));
      setBulkError("");
    };
    reader.readAsText(file);
  };

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBulkError("");
    try {
      const parsed = JSON.parse(bulkJson);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setBulkError("JSON must be a non-empty array of holiday objects.");
        return;
      }
      const fallbackBranchIds =
        formBranchIds.length > 0 ? formBranchIds : branches.map((b) => b.id);
      let createdCount = 0;
      for (const item of parsed) {
        if (!item?.name || !item?.date) continue;
        const branchIds =
          Array.isArray(item.applicableBranchIds) && item.applicableBranchIds.length > 0
            ? item.applicableBranchIds
            : fallbackBranchIds;
        const res = addHoliday({
          name: String(item.name),
          date: String(item.date),
          isOptional: Boolean(item.isOptional),
          status: item.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
          applicableBranchIds: branchIds,
        });
        if (res) createdCount++;
      }
      if (createdCount > 0) {
        setIsModalOpen(false);
      } else {
        setBulkError("No holidays were created. Check for missing fields or duplicate dates.");
      }
    } catch {
      setBulkError("Invalid JSON format. Please check your syntax.");
    }
  };

  const openEditModal = (h: Holiday) => {
    setEditingHoliday(h);
    setFormName(h.name);
    setFormDate(h.date);
    setFormClassType(h.deductEl ? "EL_DEDUCTION" : h.isOptional ? "OPTIONAL" : "PUBLIC");
    setFormStatus(h.status ?? "PUBLISHED");
    setFormBranchIds(
      h.applicableBranchIds ??
        (h as { applicableBranches?: string[] }).applicableBranches ??
        []
    );
    setIsModalOpen(true);
  };

  const handleToggleBranch = (branchId: string) => {
    setFormBranchIds((prev) =>
      prev.includes(branchId) ? prev.filter((id) => id !== branchId) : [...prev, branchId]
    );
  };

  const handleSelectAllBranches = () => {
    if (formBranchIds.length === branches.length) {
      setFormBranchIds([]);
    } else {
      setFormBranchIds(branches.map((b) => b.id));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const isOptional = formClassType === "OPTIONAL";
    const deductEl = formClassType === "EL_DEDUCTION";
    if (!formName.trim() || !formDate || formBranchIds.length === 0) {
      toast.error("Holiday name, date, and at least one location are required.");
      return;
    }
    setRangeSubmitting(true);
    try {
      if (editingHoliday) {
        await apiRequest(`/leaves/holidays/${editingHoliday.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: formName.trim(),
            date: formDate,
            isOptional,
            deductEl,
            status: formStatus,
            applicableBranchIds: formBranchIds,
          }),
        });
        toast.success(`Holiday "${formName.trim()}" updated.`);
      } else {
        const res: any = await apiRequest("/leaves/holidays", {
          method: "POST",
          body: JSON.stringify({
            name: formName.trim(),
            date: formDate,
            isOptional,
            deductEl,
            status: formStatus,
            applicableBranchIds: formBranchIds,
          }),
        });
        const created = res?.data ?? res;
        toast.success(
          deductEl
            ? `EL Holiday "${formName.trim()}" created & EL deducted.`
            : `Holiday "${formName.trim()}" created.`
        );
        if (deductEl && created?.id) {
          setLastElBanner({
            ids: [created.id],
            label: `"${formName.trim()}" (${formatDate(formDate)}) — 1 EL deducted across employees`,
          });
        }
      }
      if (typeof refreshCoreData === "function") await refreshCoreData();
      setIsModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to save holiday.");
    } finally {
      setRangeSubmitting(false);
    }
  };

  const handleRangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || rangeDates.length === 0 || formBranchIds.length === 0) {
      toast.error("Holiday name, valid date range, and at least one location are required.");
      return;
    }
    setRangeSubmitting(true);
    try {
      const res: any = await apiRequest("/leaves/holidays/batch", {
        method: "POST",
        body: JSON.stringify({
          name: formName.trim(),
          status: formStatus,
          applicableBranchIds: formBranchIds,
          days: rangeDates.map((d) => {
            const mode = rangeDayModes[d] ?? "PUBLIC";
            return {
              date: d,
              isOptional: mode === "OPTIONAL",
              deductEl: mode === "EL_DEDUCTION",
            };
          }),
        }),
      });
      const createdList: any[] = res?.data ?? res ?? [];
      const elCount = rangeDates.filter((d) => (rangeDayModes[d] ?? "PUBLIC") === "EL_DEDUCTION").length;
      toast.success(
        `Created ${rangeDates.length} holiday day(s)${elCount > 0 ? ` (${elCount} EL deducted per employee)` : ""}.`
      );
      if (elCount > 0 && Array.isArray(createdList) && createdList.length > 0) {
        setLastElBanner({
          ids: createdList.map((h: any) => h.id).filter(Boolean),
          label: `"${formName.trim()}" (${createdList.length} days, ${elCount} EL deducted)`,
        });
      }
      if (typeof refreshCoreData === "function") {
        await refreshCoreData();
      }
      setIsModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create holiday range.");
    } finally {
      setRangeSubmitting(false);
    }
  };

  const handleUndoElHoliday = (h: Holiday) => {
    setConfirmUndoHoliday(h);
  };

  const performUndoElHoliday = async () => {
    const h = confirmUndoHoliday;
    if (!h) return;
    setUndoingId(h.id);
    try {
      await apiRequest(`/leaves/holidays/${h.id}`, { method: "DELETE" });
      toast.success(`Undone "${h.name}" — 1 EL restored to employees.`);
      setConfirmUndoHoliday(null);
      if (typeof refreshCoreData === "function") await refreshCoreData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to undo EL holiday.");
    } finally {
      setUndoingId(null);
    }
  };

  const handleUndoBanner = async () => {
    if (!lastElBanner || lastElBanner.ids.length === 0) return;
    setUndoingId("banner");
    try {
      for (const hid of lastElBanner.ids) {
        await apiRequest(`/leaves/holidays/${hid}`, { method: "DELETE" });
      }
      toast.success("Holiday removed & all deducted EL restored.");
      setLastElBanner(null);
      if (typeof refreshCoreData === "function") await refreshCoreData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to undo holiday.");
    } finally {
      setUndoingId(null);
    }
  };

  const handleTogglePublish = async (h: Holiday) => {
    const nextStatus: HolidayStatus = isHolidayPublished(h) ? "DRAFT" : "PUBLISHED";
    try {
      await apiRequest(`/leaves/holidays/${h.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(`Holiday "${h.name}" set to ${nextStatus === "PUBLISHED" ? "Published" : "Draft"}.`);
      if (typeof refreshCoreData === "function") await refreshCoreData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update holiday status.");
    }
  };

  const handleDelete = (h: Holiday) => {
    setConfirmDeleteHoliday(h);
  };

  const performDeleteHoliday = async () => {
    const h = confirmDeleteHoliday;
    if (!h) return;
    setIsDeletingHoliday(true);
    try {
      await apiRequest(`/leaves/holidays/${h.id}`, { method: "DELETE" });
      toast.info(`Holiday "${h.name}" deleted.`);
      setConfirmDeleteHoliday(null);
      if (typeof refreshCoreData === "function") await refreshCoreData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete holiday.");
    } finally {
      setIsDeletingHoliday(false);
    }
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const derivedDay = formDate ? getDayOfWeek(formDate) : "";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            Annual Holiday Calendar
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            {isAdmin
              ? `Manage public and optional holidays across locations for Calendar Year ${selectedYear} (max 2 optional holidays per employee/year).`
              : `Declared public holidays and optional leaves for Calendar Year ${selectedYear} (max 2 optional holidays can be availed per year).`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Calendar Year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="h-9 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs font-semibold text-[#111312] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                CY {yr}
              </option>
            ))}
          </select>

          {isAdmin && (
            <Button onClick={openCreateModal} size="sm" className="gap-1.5">
              <Plus className="w-4 h-4" />
              Add Holiday
            </Button>
          )}
        </div>
      </div>

      {/* Yearly Breakdown Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white rounded-2xl border border-[#DDE3EA] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-[#4B5D6B]">Compulsory</span>
          <span className="text-sm font-bold font-mono text-emerald-700">{yearSummary.compulsory}</span>
        </div>
        <div className="bg-white rounded-2xl border border-[#DDE3EA] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <span className="text-xs font-medium text-[#4B5D6B] block">Optional Holidays</span>
            <span className="text-[10px] text-amber-700 font-medium">Max 2 / employee</span>
          </div>
          <span className="text-sm font-bold font-mono text-amber-700">{yearSummary.optional}</span>
        </div>
        <div className="bg-white rounded-2xl border border-[#DDE3EA] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-[#4B5D6B]">EL Holidays</span>
          <span className="text-sm font-bold font-mono text-purple-700">{yearSummary.elDays}</span>
        </div>
        <div className="bg-white rounded-2xl border border-[#DDE3EA] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-[#4B5D6B]">Total (CY {selectedYear})</span>
          <span className="text-sm font-bold font-mono text-[#111312]">{yearSummary.total}</span>
        </div>
      </div>

      {isAdmin && lastElBanner && (
        <div className="bg-purple-50 border border-purple-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-purple-900">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-purple-700 shrink-0" />
            <span>
              <strong>EL Deduction Applied:</strong> {lastElBanner.label}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={undoingId === "banner"}
              onClick={handleUndoBanner}
              className="px-3 py-1.5 rounded-lg bg-purple-700 text-white font-semibold hover:bg-purple-800 disabled:opacity-60"
            >
              {undoingId === "banner" ? "Restoring EL..." : "Undo & Restore EL"}
            </button>
            <button
              type="button"
              onClick={() => setLastElBanner(null)}
              className="px-2 py-1 text-purple-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Warning if non-admin employee has no assigned branch */}
      {!isAdmin && !currentEmployee?.branchId && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center gap-2.5 text-xs text-amber-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            Your profile does not have an assigned office location yet. Contact HR to assign your
            branch so applicable holidays appear here.
          </span>
        </div>
      )}

      {/* Filters & Search Bar */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search holiday name or day..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#DDE3EA] text-xs text-[#111312] placeholder:text-[#8E9AA7] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20"
          />
        </div>

        <select
          aria-label="Classification Filter"
          value={classificationFilter}
          onChange={(e) => setClassificationFilter(e.target.value as "ALL" | "PUBLIC" | "OPTIONAL" | "EL_DEDUCTION")}
          className="h-9 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312] focus:outline-none"
        >
          <option value="ALL">All Classifications</option>
          <option value="PUBLIC">Public Holidays</option>
          <option value="OPTIONAL">Optional Holidays</option>
          <option value="EL_DEDUCTION">EL Deduction Holidays</option>
        </select>

        {isAdmin && (
          <>
            <select
              aria-label="Status Filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "ALL" | HolidayStatus)}
              className="h-9 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312] focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
            </select>

            <select
              aria-label="Location Filter"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312] focus:outline-none"
            >
              <option value="ALL">All Locations</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city})
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#F7F9FB] border-b border-[#EDF1F6] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                <th className="py-3.5 px-5">
                  <button
                    type="button"
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-[#111312]"
                  >
                    Holiday Name
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-5">
                  <button
                    type="button"
                    onClick={() => toggleSort("date")}
                    className="inline-flex items-center gap-1 hover:text-[#111312]"
                  >
                    Date
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-5">Day of Week</th>
                <th className="py-3.5 px-5">Classification</th>
                <th className="py-3.5 px-5">Applicable Locations</th>
                {isAdmin && <th className="py-3.5 px-5">Status</th>}
                {isAdmin && <th className="py-3.5 px-5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF1F6]">
              {visibleHolidays.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 5}
                    className="py-10 px-5 text-center text-xs text-[#697586]"
                  >
                    No holidays found for Calendar Year {selectedYear}.
                  </td>
                </tr>
              ) : (
                visibleHolidays.map((h) => {
                  const published = isHolidayPublished(h);
                  const hBranches =
                    h.applicableBranchIds ??
                    (h as { applicableBranches?: string[] }).applicableBranches ??
                    [];
                  const branchNames = hBranches
                    .map((id) => branches.find((b) => b.id === id)?.city || id)
                    .join(", ");

                  return (
                    <tr key={h.id} className="group hover:bg-[#F7F9FB] transition-colors">
                      <td className="py-3.5 px-5 font-semibold text-[#111312] flex items-center gap-3">
                        <div className="w-9 h-9 rounded-2xl bg-[#A3E635]/20 text-[#111312] border border-[#80B6A1]/30 flex items-center justify-center shrink-0 group-hover:bg-[#111312] group-hover:text-[#62D84E] transition-colors">
                          <CalendarDays className="w-4 h-4" />
                        </div>
                        <span>{h.name}</span>
                      </td>
                      <td className="py-3.5 px-5 font-medium text-xs text-[#111312]">
                        {formatDate(h.date)}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-[#4B5D6B]">
                        {h.day || getDayOfWeek(h.date)}
                      </td>
                      <td className="py-3.5 px-5">
                        <Badge variant={h.deductEl ? "purple" : h.isOptional ? "warning" : "success"} size="sm">
                          {h.deductEl ? "EL Leave (Deduct 1 EL)" : h.isOptional ? "Optional Holiday" : "Public Holiday"}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-5 text-xs text-[#697586]">
                        <span className="inline-flex items-center gap-1" title={branchNames}>
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-[#8E9AA7]" />
                          {hBranches.length === branches.length && branches.length > 0
                            ? "All Pan-India Branches"
                            : branchNames || `${hBranches.length} Branch(es)`}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(h)}
                            title={published ? "Click to move to Draft" : "Click to Publish"}
                            className="cursor-pointer"
                          >
                            <Badge variant={published ? "success" : "neutral"} size="sm">
                              {published ? "Published" : "Draft"}
                            </Badge>
                          </button>
                        </td>
                      )}
                      {isAdmin && (
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {h.deductEl && (
                              <button
                                type="button"
                                disabled={undoingId === h.id}
                                onClick={() => handleUndoElHoliday(h)}
                                title="Undo EL Holiday & Restore EL to Employees"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 text-[11px] font-semibold disabled:opacity-50"
                              >
                                <RotateCcw className="w-3 h-3" />
                                {undoingId === h.id ? "Undoing..." : "Undo"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(h)}
                              title="Edit Holiday"
                              className="p-1.5 rounded-lg text-[#4B5D6B] hover:bg-[#EDF1F6] hover:text-[#111312]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(h)}
                              title="Delete Holiday"
                              className="p-1.5 rounded-lg text-[#E11D48] hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isAdmin && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={editingHoliday ? "Edit Holiday" : "Add Holiday"}
        >
          {!editingHoliday && (
            <div className="flex gap-1.5 p-1 bg-[#F7F9FB] rounded-xl border border-[#EDF1F6] mb-4">
              <button
                type="button"
                onClick={() => setModalMode("SINGLE")}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  modalMode === "SINGLE"
                    ? "bg-white text-[#111312] shadow-sm"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                Single Holiday
              </button>
              <button
                type="button"
                onClick={() => setModalMode("RANGE")}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  modalMode === "RANGE"
                    ? "bg-white text-[#111312] shadow-sm"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                Multi-Day / EL Holiday
              </button>
              <button
                type="button"
                onClick={() => setModalMode("BULK")}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  modalMode === "BULK"
                    ? "bg-white text-[#111312] shadow-sm"
                    : "text-[#697586] hover:text-[#111312]"
                }`}
              >
                Bulk JSON Upload
              </button>
            </div>
          )}

          {!editingHoliday && modalMode === "RANGE" ? (
            <form onSubmit={handleRangeSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Holiday / Break Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Year-End / Diwali Break"
                  className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] text-xs text-[#111312] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#111312] mb-1">
                    From Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={rangeFromDate}
                    onChange={(e) => setRangeFromDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] text-xs text-[#111312] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#111312] mb-1">
                    To Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={rangeToDate}
                    onChange={(e) => setRangeToDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] text-xs text-[#111312] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20"
                  />
                </div>
              </div>

              {rangeDates.length > 0 && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-semibold text-[#111312]">
                      Configure Each Day ({rangeDates.length} day{rangeDates.length === 1 ? "" : "s"})
                    </label>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          const next: Record<string, "PUBLIC" | "OPTIONAL" | "EL_DEDUCTION"> = {};
                          rangeDates.forEach((d) => { next[d] = "PUBLIC"; });
                          setRangeDayModes(next);
                        }}
                        className="font-medium text-emerald-700 hover:underline"
                      >
                        All Normal
                      </button>
                      <span className="text-gray-300">|</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next: Record<string, "PUBLIC" | "OPTIONAL" | "EL_DEDUCTION"> = {};
                          rangeDates.forEach((d) => { next[d] = "EL_DEDUCTION"; });
                          setRangeDayModes(next);
                        }}
                        className="font-medium text-purple-700 hover:underline"
                      >
                        All Deduct EL
                      </button>
                    </div>
                  </div>
                  <div className="max-h-44 overflow-y-auto border border-[#DDE3EA] rounded-xl divide-y divide-[#EDF1F6]">
                    {rangeDates.map((ds) => {
                      const mode = rangeDayModes[ds] ?? "PUBLIC";
                      const dayLabel = getDayOfWeek(ds);
                      return (
                        <div key={ds} className="flex items-center justify-between px-3 py-2 text-xs">
                          <div>
                            <span className="font-medium text-[#111312]">{formatDate(ds)}</span>
                            <span className="ml-2 text-[#697586]">({dayLabel})</span>
                          </div>
                          <select
                            value={mode}
                            onChange={(e) =>
                              setRangeDayModes((prev) => ({
                                ...prev,
                                [ds]: e.target.value as "PUBLIC" | "OPTIONAL" | "EL_DEDUCTION",
                              }))
                            }
                            className={`h-7 px-2 rounded-lg border text-[11px] font-semibold ${
                              mode === "EL_DEDUCTION"
                                ? "bg-purple-50 text-purple-700 border-purple-200"
                                : mode === "OPTIONAL"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            <option value="PUBLIC">Normal Holiday (Paid)</option>
                            <option value="EL_DEDUCTION">Mandatory Leave (Deduct 1 EL)</option>
                            <option value="OPTIONAL">Optional Holiday</option>
                          </select>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#4B5D6B] mt-1.5">
                    Summary:{" "}
                    <strong>{rangeDates.filter((d) => (rangeDayModes[d] ?? "PUBLIC") !== "EL_DEDUCTION").length}</strong> Normal/Optional Holiday(s) +{" "}
                    <strong className="text-purple-700">
                      {rangeDates.filter((d) => (rangeDayModes[d] ?? "PUBLIC") === "EL_DEDUCTION").length}
                    </strong>{" "}
                    EL Deduction Day(s) (deducted from every employee&apos;s EL — goes negative if 0 EL or on probation, adjusted by future monthly EL credits).
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Publication Status
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as HolidayStatus)}
                  className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                >
                  <option value="PUBLISHED">Published</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#111312]">
                    Applicable Locations *
                  </label>
                  <button
                    type="button"
                    onClick={handleSelectAllBranches}
                    className="text-[11px] font-medium text-[#1F8476] hover:underline"
                  >
                    {formBranchIds.length === branches.length ? "Deselect All" : "Select All"}
                  </button>
                </div>
                <div className="max-h-32 overflow-y-auto border border-[#DDE3EA] rounded-xl p-2.5 space-y-1.5">
                  {branches.map((b: any) => (
                    <label
                      key={b.id}
                      className="flex items-center gap-2 text-xs text-[#111312] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={formBranchIds.includes(b.id)}
                        onChange={() => handleToggleBranch(b.id)}
                        className="rounded border-[#DDE3EA] text-[#1F8476]"
                      />
                      <span>
                        {b.name} ({b.city})
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={rangeSubmitting || rangeDates.length === 0}>
                  {rangeSubmitting
                    ? "Creating..."
                    : rangeDates.length > 0
                      ? `Create ${rangeDates.length} Holiday(s)`
                      : "Create Holiday(s)"}
                </Button>
              </div>
            </form>
          ) : !editingHoliday && modalMode === "BULK" ? (
            <form onSubmit={handleBulkSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Upload JSON File
                </label>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleBulkFileUpload}
                  className="w-full text-xs text-[#4B5D6B] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#DDE3EA] file:text-xs file:font-semibold file:bg-[#F7F9FB] file:text-[#111312] hover:file:bg-[#EDF1F6]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Or Paste Bulk JSON *
                </label>
                <textarea
                  rows={7}
                  required
                  value={bulkJson}
                  onChange={(e) => {
                    setBulkJson(e.target.value);
                    setBulkError("");
                  }}
                  placeholder={`[\n  {\n    "name": "Republic Day",\n    "date": "2026-01-26",\n    "isOptional": false,\n    "status": "PUBLISHED"\n  }\n]`}
                  className="w-full p-3 rounded-xl border border-[#DDE3EA] font-mono text-[11px] text-[#111312] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20"
                />
                <p className="text-[11px] text-[#697586] mt-1">
                  If <code>applicableBranchIds</code> is omitted in JSON, the selected locations below will be used.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#111312]">
                    Applicable Locations *
                  </label>
                  <button
                    type="button"
                    onClick={handleSelectAllBranches}
                    className="text-[11px] font-medium text-[#1F8476] hover:underline"
                  >
                    {formBranchIds.length === branches.length ? "Deselect All" : "Select All"}
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto border border-[#DDE3EA] rounded-xl p-2.5 space-y-1.5">
                  {branches.map((b) => (
                    <label
                      key={b.id}
                      className="flex items-center gap-2 text-xs text-[#111312] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={formBranchIds.includes(b.id)}
                        onChange={() => handleToggleBranch(b.id)}
                        className="rounded border-[#DDE3EA] text-[#1F8476]"
                      />
                      <span>
                        {b.name} ({b.city})
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {bulkError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {bulkError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Upload Holidays
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">
                Holiday Name *
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g., Independence Day"
                className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] text-xs text-[#111312] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Date *
                </label>
                <input
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] text-xs text-[#111312] focus:outline-none focus:ring-2 focus:ring-[#1F8476]/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Day of Week
                </label>
                <input
                  type="text"
                  readOnly
                  value={derivedDay}
                  placeholder="Auto-derived"
                  className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB] text-xs text-[#4B5D6B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Classification
                </label>
                <select
                  value={formClassType}
                  onChange={(e) => setFormClassType(e.target.value as "PUBLIC" | "OPTIONAL" | "EL_DEDUCTION")}
                  className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                >
                  <option value="PUBLIC">Public Holiday</option>
                  <option value="OPTIONAL">Optional Holiday</option>
                  <option value="EL_DEDUCTION">Mandatory EL Leave (Deduct 1 EL)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">
                  Publication Status
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as HolidayStatus)}
                  className="w-full h-9 px-3 rounded-xl border border-[#DDE3EA] bg-white text-xs text-[#111312]"
                >
                  <option value="PUBLISHED">Published</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#111312]">
                  Applicable Locations *
                </label>
                <button
                  type="button"
                  onClick={handleSelectAllBranches}
                  className="text-[11px] font-medium text-[#1F8476] hover:underline"
                >
                  {formBranchIds.length === branches.length ? "Deselect All" : "Select All"}
                </button>
              </div>
              <div className="max-h-40 overflow-y-auto border border-[#DDE3EA] rounded-xl p-2.5 space-y-1.5">
                {branches.map((b) => (
                  <label
                    key={b.id}
                    className="flex items-center gap-2 text-xs text-[#111312] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={formBranchIds.includes(b.id)}
                      onChange={() => handleToggleBranch(b.id)}
                      className="rounded border-[#DDE3EA] text-[#1F8476]"
                    />
                    <span>
                      {b.name} ({b.city})
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                {editingHoliday ? "Save Changes" : "Create Holiday"}
              </Button>
            </div>
          </form>
          )}
        </Modal>
      )}
      <ConfirmDialog
        isOpen={Boolean(confirmUndoHoliday)}
        onClose={() => setConfirmUndoHoliday(null)}
        onConfirm={performUndoElHoliday}
        title="Undo EL Holiday"
        description={`Undo "${confirmUndoHoliday?.name || ""}" (${confirmUndoHoliday ? formatDate(confirmUndoHoliday.date) : ""})? This will delete this holiday and restore 1 EL back to every employee's account.`}
        confirmText="Undo Holiday"
        variant="warning"
        isLoading={Boolean(undoingId)}
      />
      <ConfirmDialog
        isOpen={Boolean(confirmDeleteHoliday)}
        onClose={() => setConfirmDeleteHoliday(null)}
        onConfirm={performDeleteHoliday}
        title="Delete Holiday"
        description={
          confirmDeleteHoliday?.deductEl
            ? `Delete EL holiday "${confirmDeleteHoliday.name}" (${formatDate(confirmDeleteHoliday.date)}) and restore 1 EL back to employees?`
            : `Delete holiday "${confirmDeleteHoliday?.name || ""}" (${confirmDeleteHoliday ? formatDate(confirmDeleteHoliday.date) : ""})?`
        }
        confirmText="Delete Holiday"
        variant="danger"
        isLoading={isDeletingHoliday}
      />
    </div>
  );
}
