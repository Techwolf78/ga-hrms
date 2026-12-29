import React, { useState } from "react";
import { Briefcase, Users, Plus, Pencil, Trash2, X } from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { filterVisibleEmployees } from "../../lib/employeeStatus";
import { apiRequest } from "../../lib/apiClient";
import { useToast } from "../../lib/toastContext";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { formatINR } from "../../lib/utils";

export function DesignationsPage() {
  const { designations, departments, employees: allEmployees, refreshAll } = useHrms() as any;
  const employees = filterVisibleEmployees(allEmployees ?? []);
  const { success, error: showError } = useToast();

  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingDesig, setDeletingDesig] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [form, setForm] = useState({
    title: "",
    code: "",
    departmentId: "",
    level: "L1",
    minCtc: 25000,
    maxCtc: 50000,
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({
      title: "",
      code: "",
      departmentId: departments[0]?.id || "",
      level: "L1",
      minCtc: 25000,
      maxCtc: 50000,
    });
    setModalOpen(true);
  };

  const openEdit = (d: any) => {
    setEditingId(d.id);
    setForm({
      title: d.title || "",
      code: d.code || "",
      departmentId: d.departmentId || departments[0]?.id || "",
      level: d.level || "L1",
      minCtc: Number(d.minCtc) || 0,
      maxCtc: Number(d.maxCtc) || 0,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.code.trim()) {
      showError("Title and Code are required");
      return;
    }
    if (!form.departmentId) {
      showError("Please select a Department");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        code: form.code.trim().toUpperCase(),
        departmentId: form.departmentId,
        level: form.level.trim() || "L1",
        minCtc: Number(form.minCtc) || 0,
        maxCtc: Number(form.maxCtc) || 0,
      };
      if (editingId) {
        await apiRequest(`/organization/designations/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        success("Designation updated");
      } else {
        await apiRequest("/organization/designations", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        success("Designation created");
      }
      setModalOpen(false);
      await refreshAll?.();
    } catch (err: any) {
      showError(err?.message || "Failed to save designation");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (d: any) => {
    setDeletingDesig(d);
  };

  const confirmDelete = async () => {
    if (!deletingDesig) return;
    setIsDeleting(true);
    try {
      await apiRequest(`/organization/designations/${deletingDesig.id}`, { method: "DELETE" });
      success("Designation deleted");
      setDeletingDesig(null);
      await refreshAll?.();
    } catch (err: any) {
      showError(err?.message || "Failed to delete designation");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            Designations & Job Levels
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            Corporate hierarchy levels, role titles, and standard compensation brackets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by department"
            value={selectedDeptFilter}
            onChange={(e) => setSelectedDeptFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#111312] focus:bg-white focus:outline-none focus:border-[#111312]"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d: any) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <Button onClick={openAdd} size="sm" className="gap-1.5">
            <Plus className="w-4 h-4" />
            Add Designation
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        {departments
          .filter((d: any) => selectedDeptFilter === "ALL" || d.id === selectedDeptFilter)
          .map((dept: any) => {
            const deptDesigs = designations
              .filter((desig: any) => desig.departmentId === dept.id)
              .sort((a: any, b: any) => String(a.title).localeCompare(String(b.title)));
            if (deptDesigs.length === 0 && selectedDeptFilter === "ALL") return null;
            const deptEmpCount = deptDesigs.reduce(
              (sum: number, desig: any) =>
                sum + employees.filter((e: any) => e.designationId === desig.id).length,
              0
            );

            return (
              <div
                key={dept.id}
                className="bg-white rounded-3xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] overflow-hidden"
              >
                <div className="px-5 py-3 bg-[#F7F9FB] border-b border-[#EDF1F6] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-[#111312]">{dept.name}</h2>
                    <span className="text-[11px] text-[#697586] tabular-nums">
                      {deptDesigs.length} {deptDesigs.length === 1 ? "designation" : "designations"} ·{" "}
                      {deptEmpCount} {deptEmpCount === 1 ? "employee" : "employees"}
                    </span>
                  </div>
                </div>
                {deptDesigs.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#697586]">
                    No designations assigned to {dept.name} yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-[#EDF1F6] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                          <th className="py-3 px-5">Designation Title</th>
                          <th className="py-3 px-5">Code</th>
                          <th className="py-3 px-5">Career Level</th>
                          <th className="py-3 px-5">Standard CTC Band (Monthly)</th>
                          <th className="py-3 px-5 text-center">Incumbents</th>
                          <th className="py-3 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDF1F6]">
                        {deptDesigs.map((desig: any) => {
                          const count = employees.filter(
                            (e: any) => e.designationId === desig.id
                          ).length;

                          return (
                            <tr key={desig.id} className="group hover:bg-[#F7F9FB] transition-colors">
                              <td className="py-3.5 px-5 font-semibold text-[#111312] flex items-center gap-3">
                                <div className="w-8 h-8 rounded-xl bg-[#A3E635]/20 text-[#111312] border border-[#80B6A1]/30 flex items-center justify-center shrink-0">
                                  <Briefcase className="w-3.5 h-3.5" />
                                </div>
                                <span>{desig.title}</span>
                              </td>
                              <td className="py-3.5 px-5">
                                <span className="font-mono text-xs font-semibold text-[#111312] bg-[#F7F9FB] border border-[#DDE3EA] px-2.5 py-0.5 rounded-full">
                                  {desig.code}
                                </span>
                              </td>
                              <td className="py-3.5 px-5">
                                <Badge variant="neutral" size="sm">
                                  {desig.level}
                                </Badge>
                              </td>
                              <td className="py-3.5 px-5 text-xs font-medium text-[#4B5D6B]">
                                {formatINR(desig.minCtc)} - {formatINR(desig.maxCtc)}
                              </td>
                              <td className="py-3.5 px-5 text-center">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#111312] bg-[#A3E635]/20 px-3 py-1 rounded-full text-xs border border-[#80B6A1]/30">
                                  <Users className="w-3.5 h-3.5" />
                                  {count}
                                </span>
                              </td>
                              <td className="py-3.5 px-5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEdit(desig)}
                                    className="p-1.5 rounded-lg border border-[#DDE3EA] hover:bg-[#F7F9FB] text-[#4B5D6B]"
                                    title="Edit"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(desig)}
                                    className="p-1.5 rounded-lg border border-[#DDE3EA] hover:bg-rose-50 text-rose-600"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-[#DDE3EA] shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#EDF1F6] pb-3">
              <h2 className="text-base font-bold text-[#111312]">
                {editingId ? "Edit Designation" : "Add Designation"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg hover:bg-[#F7F9FB] text-[#697586]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#111312] mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-sm"
                  placeholder="e.g. Senior Software Engineer"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#111312] mb-1">Code *</label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                    className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-sm font-mono uppercase"
                    placeholder="SSE"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#111312] mb-1">Career Level</label>
                  <input
                    type="text"
                    value={form.level}
                    onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
                    className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-sm"
                    placeholder="L3"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#111312] mb-1">Department *</label>
                <select
                  required
                  value={form.departmentId}
                  onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
                  className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Select Department</option>
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#111312] mb-1">Min Monthly CTC</label>
                  <input
                    type="number"
                    min={0}
                    value={form.minCtc}
                    onChange={(e) => setForm((f) => ({ ...f, minCtc: Number(e.target.value) }))}
                    className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#111312] mb-1">Max Monthly CTC</label>
                  <input
                    type="number"
                    min={0}
                    value={form.maxCtc}
                    onChange={(e) => setForm((f) => ({ ...f, maxCtc: Number(e.target.value) }))}
                    className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save Changes" : "Create"}
              </Button>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(deletingDesig)}
        onClose={() => setDeletingDesig(null)}
        onConfirm={confirmDelete}
        title="Delete Designation"
        description={`Delete designation "${deletingDesig?.title || ""}"?`}
        confirmText="Delete"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}
