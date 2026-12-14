import React, { useMemo, useState } from "react";
import { Copy, Edit2, Plus, Trash2 } from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { Input } from "../../components/ui/Input";
import {
  KraTemplate,
  KraTemplateItem,
  KraTemplateScope,
  KraTemplateStatus,
} from "../../types/hrms";

type FilterTab = "ALL" | KraTemplateScope | "ARCHIVED";

const EMPTY_ITEM = (): KraTemplateItem => ({
  id: `tpl-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  kraTitle: "",
  kpiDescription: "",
  targetMetric: "",
  weightage: 20,
});

export function KraTemplatesTab() {
  const {
    kraTemplates,
    departments,
    designations,
    createKraTemplate,
    updateKraTemplate,
    duplicateKraTemplate,
    deleteKraTemplate,
  } = useHrms();

  const [filterTab, setFilterTab] = useState<FilterTab>("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<KraTemplate | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState<KraTemplateScope>("DEPARTMENT");
  const [departmentId, setDepartmentId] = useState("");
  const [designationId, setDesignationId] = useState("");
  const [status, setStatus] = useState<KraTemplateStatus>("ACTIVE");
  const [items, setItems] = useState<KraTemplateItem[]>([EMPTY_ITEM()]);

  const filtered = useMemo(() => {
    return kraTemplates.filter((t) => {
      if (filterTab === "ARCHIVED") return t.status === "ARCHIVED";
      if (t.status === "ARCHIVED") return false;
      if (filterTab === "ALL") return true;
      return t.scope === filterTab;
    });
  }, [kraTemplates, filterTab]);

  const totalWeight = useMemo(
    () => items.reduce((sum, i) => sum + Number(i.weightage || 0), 0),
    [items]
  );

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setScope("DEPARTMENT");
    setDepartmentId(departments[0]?.id || "");
    setDesignationId("");
    setStatus("ACTIVE");
    setItems([EMPTY_ITEM()]);
    setIsModalOpen(true);
  };

  const openEdit = (tpl: KraTemplate) => {
    setEditing(tpl);
    setName(tpl.name);
    setDescription(tpl.description);
    setScope(tpl.scope);
    setDepartmentId(tpl.departmentId || "");
    setDesignationId(tpl.designationId || "");
    setStatus(tpl.status);
    setItems(tpl.items.length > 0 ? tpl.items : [EMPTY_ITEM()]);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    const cleanedItems = items.filter((i) => i.kraTitle.trim());
    const payload = {
      name: name.trim(),
      description: description.trim(),
      scope,
      departmentId: scope === "ORGANIZATION" ? null : departmentId || null,
      designationId: scope === "DESIGNATION" ? designationId || null : null,
      status,
      items: cleanedItems,
    };

    if (editing) {
      await updateKraTemplate(editing.id, payload);
    } else {
      await createKraTemplate(payload);
    }
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl border border-[#DDE3EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#111312]">Reusable KRA / KPI Templates</h3>
          <p className="text-xs text-[#697586]">
            Build organization, department, and designation templates. Editing a template never mutates existing employee assignments.
          </p>
        </div>
        <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={openCreate}>
          New Template
        </Button>
      </div>

      <div className="inline-flex p-1 bg-white rounded-xl border border-[#DDE3EA] gap-1 overflow-x-auto max-w-full">
        {(
          [
            { id: "ALL", label: "All Active" },
            { id: "ORGANIZATION", label: "Organization-wide" },
            { id: "DEPARTMENT", label: "Department-wise" },
            { id: "DESIGNATION", label: "Designation-wise" },
            { id: "ARCHIVED", label: "Archived" },
          ] as { id: FilterTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
              filterTab === tab.id
                ? "bg-[#111312] text-white"
                : "text-[#697586] hover:text-[#111312]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-[#DDE3EA] text-center">
          <p className="text-xs font-semibold text-[#111312]">No KRA templates in this view</p>
          <p className="text-[11px] text-[#697586] mt-1">
            Create department or designation templates so managers can assign standardized KRAs quickly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((tpl) => {
            const deptName = departments.find((d) => d.id === tpl.departmentId)?.name;
            const desigName = designations.find((d) => d.id === tpl.designationId)?.title;
            const weightSum = tpl.items.reduce((s, i) => s + Number(i.weightage || 0), 0);
            return (
              <div key={tpl.id} className="bg-white p-4 rounded-2xl border border-[#DDE3EA] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-[#111312]">{tpl.name}</h4>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F7F9FB] border border-[#DDE3EA] text-[#111312]">
                        {tpl.scope}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#188038]">
                        {tpl.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#697586] mt-0.5">
                      {deptName ? `${deptName}` : "All Departments"}
                      {desigName ? ` • ${desigName}` : ""}
                      {tpl.description ? ` — ${tpl.description}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(tpl)}
                      title="Edit Template"
                      className="p-1.5 rounded-lg text-[#697586] hover:text-[#111312] hover:bg-[#F7F9FB]"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void duplicateKraTemplate(tpl.id)}
                      title="Duplicate Template"
                      className="p-1.5 rounded-lg text-[#697586] hover:text-[#111312] hover:bg-[#F7F9FB]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteKraTemplate(tpl.id)}
                      title="Delete Template"
                      className="p-1.5 rounded-lg text-[#697586] hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {tpl.items.map((item) => (
                    <div
                      key={item.id}
                      className="px-3 py-2 rounded-xl bg-[#F7F9FB] border border-[#DDE3EA] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#111312] truncate">{item.kraTitle}</div>
                        <div className="text-[11px] text-[#697586] truncate">
                          {item.kpiDescription} {item.targetMetric ? `• Target: ${item.targetMetric}` : ""}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#111312] shrink-0">
                        {item.weightage}%
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#DDE3EA]">
                  <span className="text-[#697586]">{tpl.items.length} KRA(s)</span>
                  <span className={`font-bold ${weightSum === 100 ? "text-[#188038]" : "text-amber-600"}`}>
                    Total Weightage: {weightSum}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? `Edit Template: ${editing.name}` : "Create KRA / KPI Template"}
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Template Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. IT – Software Engineer"
            />
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">Scope</label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as KraTemplateScope)}
                className="w-full h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-white"
              >
                <option value="ORGANIZATION">Organization-wide</option>
                <option value="DEPARTMENT">Department-wise</option>
                <option value="DESIGNATION">Designation-wise</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {scope !== "ORGANIZATION" && (
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">Department</label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-white"
                >
                  <option value="">Select Department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
            )}
            {scope === "DESIGNATION" && (
              <div>
                <label className="block text-xs font-semibold text-[#111312] mb-1">Designation</label>
                <select
                  value={designationId}
                  onChange={(e) => setDesignationId(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-white"
                >
                  <option value="">Select Designation</option>
                  {designations.map((d) => (
                    <option key={d.id} value={d.id}>{d.title}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#111312] mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as KraTemplateStatus)}
                className="w-full h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-white"
              >
                <option value="DRAFT">Draft</option>
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          </div>

          <Input
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Template purpose and applicability"
          />

          <div className="space-y-2.5 pt-2 border-t border-[#DDE3EA]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#111312]">
                Template KRAs &amp; KPIs{" "}
                <span className={totalWeight === 100 ? "text-[#188038]" : "text-amber-600"}>
                  ({totalWeight}% / 100%)
                </span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setItems((prev) => [...prev, EMPTY_ITEM()])}
              >
                Add KRA
              </Button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <div key={item.id} className="p-3 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB] space-y-2">
                  <div className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-8">
                      <Input
                        label={`KRA #${idx + 1} Title`}
                        value={item.kraTitle}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) => (x.id === item.id ? { ...x, kraTitle: e.target.value } : x))
                          )
                        }
                        placeholder="e.g. Software Development"
                      />
                    </div>
                    <div className="col-span-3">
                      <Input
                        label="Weight %"
                        type="number"
                        min={1}
                        max={100}
                        value={item.weightage}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.id === item.id ? { ...x, weightage: Number(e.target.value) } : x
                            )
                          )
                        }
                      />
                    </div>
                    <div className="col-span-1 flex justify-end pb-1">
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => (prev.length > 1 ? prev.filter((x) => x.id !== item.id) : prev))
                        }
                        className="p-1.5 rounded-lg text-[#697586] hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      label="KPI Outcome"
                      value={item.kpiDescription}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, kpiDescription: e.target.value } : x))
                        )
                      }
                      placeholder="e.g. Timely sprint delivery"
                    />
                    <Input
                      label="Target Metric"
                      value={item.targetMetric}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, targetMetric: e.target.value } : x))
                        )
                      }
                      placeholder="e.g. >= 95% on-time"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#DDE3EA]">
            <Button variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSave()}>
              Save Template
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

