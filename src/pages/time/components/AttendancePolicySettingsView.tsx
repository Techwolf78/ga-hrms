import React, { useState } from "react";
import { Lock, Unlock, Save } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { useHrms } from "../../../lib/hrmsContext";
import { useToast } from "../../../lib/toastContext";

export function AttendancePolicySettingsView() {
  const { settings, updateSettings } = useHrms();
  const toast = useToast();

  const [periodLocked, setPeriodLocked] = useState(false);
  const [showLockConfirm, setShowLockConfirm] = useState(false);
  const [standardHours, setStandardHours] = useState(settings?.dailyStandardHours ?? 0);

  const handleSavePolicy = () => {
    updateSettings({
      dailyStandardHours: Number(standardHours),
    });
    toast.success("Attendance standard hours saved.");
  };

  const handleTogglePeriodLock = () => {
    setPeriodLocked(!periodLocked);
    setShowLockConfirm(false);
    toast.info(
      !periodLocked
        ? "Attendance period locked for payroll finalization."
        : "Attendance period reopened for authorized corrections."
    );
  };

  return (
    <div className="space-y-4">
      {/* Period Lock & Payroll Readiness Card */}
      <div className="bg-white p-4 rounded-card border border-surface-border shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-text-primary">
              Attendance Period Status
            </span>
            <Badge variant={periodLocked ? "warning" : "success"} size="sm" dot>
              {periodLocked ? "Locked for Payroll" : "Open for Operations"}
            </Badge>
          </div>
          <p className="text-xs text-text-secondary">
            {periodLocked
              ? "All daily attendance and regularizations are frozen. Edits require administrative reopening."
              : "Settle all exception items before locking the period for payroll."}
          </p>
        </div>

        <Button
          variant={periodLocked ? "outline" : "primary"}
          size="sm"
          onClick={() => setShowLockConfirm(true)}
          className="h-8 text-xs font-medium shrink-0"
          leftIcon={periodLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
        >
          {periodLocked ? "Reopen Period" : "Lock Period for Payroll"}
        </Button>
      </div>

      {/* Full-Day Standard Hours (persisted in CompanySettings) */}
      <div className="bg-white p-4 rounded-card border border-surface-border shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div>
          <label className="font-semibold text-text-primary block">
            Full-Day Standard Hours
          </label>
          <span className="text-text-secondary text-[11px]">
            Hours required for a standard paid day (shift-level grace, half-day &amp; day-wise timings are configured in each Shift Policy above).
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="number"
            step="0.5"
            min={0}
            value={standardHours}
            onChange={(e) => setStandardHours(parseFloat(e.target.value) || 0)}
            className="w-20 h-8 px-2 rounded-input border border-surface-border focus:outline-none focus:border-brand-primary font-mono tabular-nums text-xs"
          />
          <Button
            variant="primary"
            size="sm"
            onClick={handleSavePolicy}
            className="h-8 text-xs font-medium"
            leftIcon={<Save className="w-3.5 h-3.5" />}
          >
            Save
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showLockConfirm}
        onClose={() => setShowLockConfirm(false)}
        onConfirm={handleTogglePeriodLock}
        title={periodLocked ? "Reopen Attendance Period?" : "Lock Period for Payroll?"}
        description={
          periodLocked
            ? "Reopening permits HR Admins and Managers to accept new regularizations. Ensure to re-lock before payroll export."
            : "Locking the period freezes all attendance calculations. Staff will not be able to file further regularizations for this cycle."
        }
        confirmText={periodLocked ? "Reopen Period" : "Lock Period"}
        variant={periodLocked ? "primary" : "danger"}
      />
    </div>
  );
}
