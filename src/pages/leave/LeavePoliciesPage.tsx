import React, { useState } from "react";
import {
  ShieldCheck,
  Edit2,
  Calendar,
  Layers,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { useHrms } from "../../lib/hrmsContext";
import { useAuth } from "../../lib/authContext";
import { useToast } from "../../lib/toastContext";
import { apiRequest } from "../../lib/apiClient";
import { LeaveType } from "../../types/hrms";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Modal } from "../../components/ui/Modal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Input } from "../../components/ui/Input";

export function LeavePoliciesPage() {
  const { leaveTypes, updateLeavePolicy } = useHrms();
  const { user } = useAuth();
  const toast = useToast();
  const [isRunningCarryForward, setIsRunningCarryForward] = useState(false);
  const [showCarryForwardConfirm, setShowCarryForwardConfirm] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<LeaveType | null>(null);

  const [annualQuota, setAnnualQuota] = useState(12);
  const [accrualDays, setAccrualDays] = useState(30);
  const [carryForwardMax, setCarryForwardMax] = useState(0);

  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

  const toAccrualDays = (policy: LeaveType) => {
    if (policy.accrualDays !== undefined && policy.accrualDays !== null) {
      return policy.accrualDays;
    }
    if (policy.annualQuota <= 0 || policy.monthlyAccrual <= 0) return 0;
    return Math.round(360 / policy.annualQuota);
  };

  const handleOpenEdit = (policy: LeaveType) => {
    setEditingPolicy(policy);
    setAnnualQuota(policy.annualQuota);
    setAccrualDays(toAccrualDays(policy));
    setCarryForwardMax(policy.carryForwardMax);
  };

  const handleSave = () => {
    if (!editingPolicy) return;
    const days = Number(accrualDays);
    const monthlyAccrual = days > 0 ? Number((30 / days).toFixed(2)) : 0;
    updateLeavePolicy(editingPolicy.id, {
      annualQuota: Number(annualQuota),
      monthlyAccrual,
      accrualDays: days,
      carryForwardMax: Number(carryForwardMax),
    });
    setEditingPolicy(null);
  };

  const handleApply2027Policy = () => {
    leaveTypes.forEach((lt) => {
      if (lt.code === "CL") {
        updateLeavePolicy(lt.id, { annualQuota: 8, monthlyAccrual: 0.67, accrualDays: 45, carryForwardMax: 0 });
      } else if (lt.code === "EL") {
        updateLeavePolicy(lt.id, { annualQuota: 12, monthlyAccrual: 1, accrualDays: 30, carryForwardMax: 9 });
      } else if (lt.code === "SL") {
        updateLeavePolicy(lt.id, { annualQuota: 8, monthlyAccrual: 0.67, accrualDays: 45, carryForwardMax: 0 });
      }
    });
  };

  const handleRunCarryForward = () => {
    setShowCarryForwardConfirm(true);
  };

  const confirmRunCarryForward = async () => {
    setIsRunningCarryForward(true);
    try {
      const res = await apiRequest<{ processed: number }>("/leaves/carry-forward", {
        method: "POST",
      });
      setShowCarryForwardConfirm(false);
      toast.success(`EL Carry Forward processed for ${res?.processed ?? 0} employee(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to run EL carry forward.");
    } finally {
      setIsRunningCarryForward(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            Leave Policies &amp; Accrual Rules
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            Configurable statutory annual quotas, day-based accrual schedules, and year-end carry-forward limits.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="outline"
            disabled={isRunningCarryForward}
            onClick={handleRunCarryForward}
          >
            {isRunningCarryForward ? "Processing..." : "Run EL Carry Forward"}
          </Button>
          <Button size="sm" onClick={handleApply2027Policy}>
            Apply 2027 Leave Policy
          </Button>
        </div>
      </div>

      {/* Policy Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {leaveTypes.map((policy) => (
          <div
            key={policy.id}
            className="group bg-white rounded-3xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] hover:border-[#111312]/30 hover:shadow-[0_8px_24px_rgba(3,45,66,0.08)] transition-all duration-200 flex flex-col justify-between overflow-hidden"
          >
            <div className="p-6">
              {/* Card Header */}
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#A3E635]/20 text-[#111312] border border-[#80B6A1]/30 flex items-center justify-center shrink-0 group-hover:bg-[#111312] group-hover:text-[#62D84E] transition-colors">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#111312] group-hover:text-[#111312] leading-tight transition-colors">
                      {policy.name}
                    </h2>
                    <span className="text-[11px] font-mono text-[#697586] font-semibold">
                      {policy.code}
                    </span>
                  </div>
                </div>

                {isAdmin && (
                  <button
                    onClick={() => handleOpenEdit(policy)}
                    className="p-2 text-[#697586] hover:text-[#111312] hover:bg-[#A3E635]/20 rounded-full transition-colors"
                    title="Configure Policy"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Description */}
              <p className="text-xs text-[#697586] leading-relaxed mb-4 min-h-[36px]">
                {policy.description}
              </p>

              {/* Metrics Grid */}
              <div className="space-y-2.5 text-xs pt-3 border-t border-[#DDE3EA]">
                <div className="flex justify-between items-center">
                  <span className="text-[#697586]">Annual Entitlement:</span>
                  <span className="font-bold text-[#1B2430] text-sm">
                    {policy.annualQuota} Days
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-[#697586]">Accrual Rate:</span>
                  <span className="font-semibold text-[#1B2430]">
                    {toAccrualDays(policy) > 0
                      ? `1 leave / ${toAccrualDays(policy)} days`
                      : "No accrual"}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-[#697586]">Max Carry-Forward:</span>
                  <span className="font-semibold text-[#1B2430]">
                    {policy.carryForwardMax > 0 ? `${policy.carryForwardMax} Days` : "0 (Lapses Yearly)"}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-[#697586]">Compensation:</span>
                  <Badge variant={policy.isPaid ? "success" : "neutral"} size="sm">
                    {policy.isPaid ? "Paid Leave" : "Leave Without Pay (Unpaid)"}
                  </Badge>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-[#697586]">Encashable:</span>
                  <span className="text-xs font-medium text-[#1B2430]">
                    {policy.isEncashable ? "Yes (On Separation)" : "Non-encashable"}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Action Footer */}
            <div className="px-5 py-3 bg-[#F7F9FB] border-t border-[#DDE3EA] flex items-center justify-between">
              <span className="text-[11px] text-[#697586]">GA Statutory Policy</span>
              {isAdmin ? (
                <button
                  onClick={() => handleOpenEdit(policy)}
                  className="text-xs font-semibold text-[#111312] hover:text-[#166C61] flex items-center gap-1"
                >
                  <span>Edit Parameters</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-[11px] text-[#697586]">Active Rule</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Edit Policy Modal */}
      <Modal
        isOpen={!!editingPolicy}
        onClose={() => setEditingPolicy(null)}
        title={`Configure ${editingPolicy?.name} (${editingPolicy?.code})`}
        description="Modify annual quotas, day-based accrual rates, and year-end carry forward caps."
      >
        <div className="space-y-4">
          <Input
            label="Annual Entitlement Quota (Days / Year)"
            type="number"
            value={annualQuota}
            onChange={(e) => setAnnualQuota(Number(e.target.value))}
            min={0}
            required
          />

          <Input
            label="Accrual Interval (Days per 1 Leave)"
            type="number"
            step="1"
            value={accrualDays}
            onChange={(e) => setAccrualDays(Number(e.target.value))}
            min={0}
            required
          />

          <Input
            label="Maximum Carry Forward Cap (Days)"
            type="number"
            value={carryForwardMax}
            onChange={(e) => setCarryForwardMax(Number(e.target.value))}
            min={0}
            required
          />

          <div className="p-3 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] text-xs text-[#697586] space-y-1">
            <div className="flex justify-between font-medium">
              <span>Policy Mode:</span>
              <span className="text-[#1B2430] font-semibold">{editingPolicy?.isPaid ? "Paid Leave" : "Leave Without Pay"}</span>
            </div>
            <div className="flex justify-between font-medium">
              <span>Encashable:</span>
              <span className="text-[#1B2430] font-semibold">{editingPolicy?.isEncashable ? "Permitted" : "No"}</span>
            </div>
          </div>

          <div className="pt-3 flex justify-end gap-2.5 border-t border-[#DDE3EA]">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditingPolicy(null)}
              className="text-xs border-[#DDE3EA]"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              className="text-xs bg-[#A3E635] hover:bg-[#BEF264] text-[#111312]"
            >
              Save Policy
            </Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog
        isOpen={showCarryForwardConfirm}
        onClose={() => setShowCarryForwardConfirm(false)}
        onConfirm={confirmRunCarryForward}
        title="Run Year-End EL Carry Forward"
        description="Run Year-End EL Carry Forward for all employees under Leave Policy 2027 (max 9 days, max 3 for post-June joiners)?"
        confirmText="Run Carry Forward"
        variant="warning"
        isLoading={isRunningCarryForward}
      />
    </div>
  );
}
