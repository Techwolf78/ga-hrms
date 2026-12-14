import React, { useEffect, useMemo, useState } from "react";
import { History, Plus, Trash2 } from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { Input } from "../../components/ui/Input";
import { Employee, EmployeeKraAssignment, KraKpiItem } from "../../types/hrms";

interface KraAssignmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  cycleId: string;
  initialEmployeeId?: string;
  selectableEmployees: Employee[];
  assignedByEmployeeId: string;
}

const makeBlankItem = (assignedBy: string): KraKpiItem => ({
  id: `kra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  kraTitle: "",
  kpiDescription: "",
  targetMetric: "",
  weightage: 25,
  assignedByEmployeeId: assignedBy,
  assignedDate: new Date().toISOString().split("T")[0],
});

export function KraAssignmentModal({
  isOpen,
  onClose,
  cycleId,
  initialEmployeeId,
  selectableEmployees,
  assignedByEmployeeId,
}: KraAssignmentModalProps) {
  const { kraTemplates, kraAssignments, saveKraAssignment, reviseKraAssignment } = useHrms();

  const [employeeId, setEmployeeId] = useState(initialEmployeeId || selectableEmployees[0]?.id || "");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [items, setItems] = useState<KraKpiItem[]>([makeBlankItem(assignedByEmployeeId)]);
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [revisionReason, setRevisionReason] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const currentAssignment: EmployeeKraAssignment | undefined = useMemo(
    () =>
      kraAssignments.find(
        (k) =>
          k.cycleId === cycleId &&
          (k.employeeId === employeeId ||
            selectableEmployees.find((e) => e.id === employeeId)?.employeeCode === k.employeeId)
      ),
    [kraAssignments, cycleId, employeeId, selectableEmployees]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialEmployeeId) setEmployeeId(initialEmployeeId);
  }, [isOpen, initialEmployeeId]);

  useEffect(() => {
    if (!isOpen) return;
    if (currentAssignment && currentAssignment.items.length > 0) {
      setItems(currentAssignment.items);
      setEffectiveFrom(currentAssignment.effectiveFrom || "");
      setEffectiveTo(currentAssignment.effectiveTo || "");
      setSelectedTemplateId(currentAssignment.templateId || "");
    } else {
      setItems([makeBlankItem(assignedByEmployeeId)]);
      setEffectiveFrom("");
      setEffectiveTo("");
      setSelectedTemplateId("");
    }
    setRevisionReason("");
    setShowHistory(false);
  }, [isOpen, currentAssignment, assignedByEmployeeId]);

  const isLocked =
    currentAssignment?.status === "LOCKED" || currentAssignment?.status === "ACKNOWLEDGED";

  const totalWeight = useMemo(
    () => Math.round(items.reduce((s, i) => s + Number(i.weightage || 0), 0) * 100) / 100,
    [items]
  );

  const handleApplyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = kraTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    const today = new Date().toISOString().split("T")[0];
    setItems(
      tpl.items.map((ti) => ({
        id: `kra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kraTitle: ti.kraTitle,
        kpiDescription: ti.kpiDescription,
        targetMetric: ti.targetMetric,
        weightage: ti.weightage,
        assignedByEmployeeId,
        assignedDate: today,
      }))
    );
  };

  const handleSave = async (publish: boolean) => {
    if (!employeeId || !cycleId) return;
    const cleaned = items.filter((i) => i.kraTitle.trim());
    if (cleaned.length === 0) return;

    setIsSaving(true);
    try {
      let ok = false;
      if (isLocked) {
        ok = await reviseKraAssignment({
          employeeId,
          cycleId,
          items: cleaned,
          reason: revisionReason.trim() || "Updated targets/objectives",
          publish,
        });
      } else {
        ok = await saveKraAssignment({
          employeeId,
          cycleId,
          items: cleaned,
          status: publish ? "PUBLISHED" : "DRAFT",
          templateId: selectedTemplateId || null,
          effectiveFrom: effectiveFrom || null,
          effectiveTo: effectiveTo || null,
        });
      }
      if (ok) onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isLocked ? "Revise Locked KRA Assignment" : "Assign / Edit KRA & KPIs"}
      size="lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#111312] mb-1">Employee</label>
            <select
              value={employeeId}
              disabled={Boolean(initialEmployeeId)}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-white disabled:bg-[#F7F9FB]"
            >
              {selectableEmployees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.firstName} {e.lastName} ({e.employeeCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111312] mb-1">
              Load from KRA Template (Optional)
            </label>
            <select
              value={selectedTemplateId}
              onChange={(e) => handleApplyTemplate(e.target.value)}
              className="w-full h-9 px-3 text-xs border border-[#DDE3EA] rounded-lg bg-white"
            >
              <option value="">-- Select Template --</option>
              {kraTemplates
                .filter((t) => t.status === "ACTIVE")
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.scope})
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Effective From"
            type="date"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
          />
          <Input
            label="Effective To"
            type="date"
            value={effectiveTo}
            onChange={(e) => setEffectiveTo(e.target.value)}
          />
        </div>

        {currentAssignment && (
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F7F9FB] border border-[#DDE3EA] text-xs">
            <span>
              Version <strong>v{currentAssignment.version || 1}</strong> • Status:{" "}
              <strong>{currentAssignment.status || "DRAFT"}</strong>
            </span>
            {(currentAssignment.history?.length || 0) > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory((s) => !s)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#111312] underline cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>{showHistory ? "Hide History" : `Version History (${currentAssignment.history?.length})`}</span>
              </button>
            )}
          </div>
        )}

        {showHistory && currentAssignment?.history && (
          <div className="space-y-2 p-3 rounded-xl bg-[#F7F9FB] border border-[#DDE3EA] max-h-40 overflow-y-auto text-xs">
            {currentAssignment.history.map((h) => (
              <div key={h.version} className="p-2 rounded-lg bg-white border border-[#DDE3EA]">
                <div className="font-bold text-[#111312]">
                  v{h.version} ({h.status}) — {h.reason || "Archived"}
                </div>
                <div className="text-[11px] text-[#697586]">
                  {h.items.map((i) => `${i.kraTitle} (${i.weightage}%)`).join(", ")}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2.5 pt-2 border-t border-[#DDE3EA]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#111312]">
              Assigned KRAs &amp; KPIs{" "}
              <span className={totalWeight === 100 ? "text-[#188038]" : "text-amber-600"}>
                (Total: {totalWeight}% / 100%)
              </span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setItems((prev) => [...prev, makeBlankItem(assignedByEmployeeId)])}
            >
              Add Row
            </Button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {items.map((item, idx) => (
              <div key={item.id} className="p-3 rounded-xl border border-[#DDE3EA] bg-[#F7F9FB] space-y-2">
                <div className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-8">
                    <Input
                      label={`KRA #${idx + 1}`}
                      value={item.kraTitle}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, kraTitle: e.target.value } : x))
                        )
                      }
                      placeholder="e.g. Project Ownership"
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
                    label="KPI Measurement"
                    value={item.kpiDescription}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, kpiDescription: e.target.value } : x))
                      )
                    }
                    placeholder="Measurable outcome"
                  />
                  <Input
                    label="Target"
                    value={item.targetMetric}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, targetMetric: e.target.value } : x))
                      )
                    }
                    placeholder="e.g. 99.9% uptime"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {isLocked && (
          <Input
            label="Revision Reason (Creates New Version & Preserves History)"
            value={revisionReason}
            onChange={(e) => setRevisionReason(e.target.value)}
            placeholder="e.g. Role expanded / mid-year target adjustment"
          />
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[#DDE3EA]">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isSaving}
            onClick={() => void handleSave(false)}
          >
            Save Draft
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={isSaving || totalWeight !== 100}
            onClick={() => void handleSave(true)}
          >
            {isLocked ? "Publish New Version" : "Publish (100%)"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

