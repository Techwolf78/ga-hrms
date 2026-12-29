import React, { useEffect, useMemo, useState } from "react";
import { Lock, Unlock, Save, Mail, Send, Calendar } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { useHrms } from "../../../lib/hrmsContext";
import { useToast } from "../../../lib/toastContext";
import { apiRequest } from "../../../lib/apiClient";
import { formatDate } from "../../../lib/utils";
import { getLastSaturdayOfMonthStr, getWorkingLastSaturdays } from "../../../lib/holidayUtils";

export function AttendancePolicySettingsView() {
  const { settings, shifts, updateSettings } = useHrms();
  const toast = useToast();

  const formatTimeFromSec = (totalSec: number) => {
    const normalized = ((totalSec % 86400) + 86400) % 86400;
    const hh = Math.floor(normalized / 3600);
    const mm = Math.floor((normalized % 3600) / 60);
    const ss = normalized % 60;
    const period = hh >= 12 ? "PM" : "AM";
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${String(h12).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")} ${period}`;
  };

  const toSec = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return (h || 0) * 3600 + (m || 0) * 60;
  };

  const primaryShift = shifts[0];
  const policyFallback = settings?.attendancePolicy;
  const activeStartStr = primaryShift?.startTime || "";
  const activeGraceMins = primaryShift?.graceMinutes ?? settings?.gracePeriodMinutes ?? 0;
  const activeLateTill = primaryShift?.lateMarkAllowedTill ?? policyFallback?.lateMarkAllowedTill ?? "";
  const lateWindowSummary = (() => {
    if (!activeStartStr || !/^\d{1,2}:\d{2}/.test(activeStartStr)) {
      return "the employee's configured shift grace cutoff and late-mark limit";
    }
    const startSec = toSec(activeStartStr);
    const lateStartSec = startSec + (activeGraceMins + 1) * 60;
    if (activeLateTill && /^\d{1,2}:\d{2}/.test(activeLateTill)) {
      const cutoffSec = toSec(activeLateTill) + 59;
      return `between ${formatTimeFromSec(lateStartSec)} and ${formatTimeFromSec(cutoffSec)}`;
    }
    return `after ${formatTimeFromSec(startSec + activeGraceMins * 60 + 59)}`;
  })();

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [periodLocked, setPeriodLocked] = useState(false);
  const [showLockConfirm, setShowLockConfirm] = useState(false);
  const [standardHours, setStandardHours] = useState(settings?.dailyStandardHours ?? 0);

  const savedLateConfig = settings?.attendancePolicy?.lateArrivalEmail;
  const [lateAlertEnabled, setLateAlertEnabled] = useState(savedLateConfig?.enabled ?? true);
  const [lateAlertCcSelf, setLateAlertCcSelf] = useState(savedLateConfig?.ccSelf ?? true);
  const [lateAlertCcEmails, setLateAlertCcEmails] = useState((savedLateConfig?.ccEmails ?? []).join(", "));
  const [testEmailTo, setTestEmailTo] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    setStandardHours(settings?.dailyStandardHours ?? 0);
  }, [settings?.dailyStandardHours]);

  useEffect(() => {
    const cfg = settings?.attendancePolicy?.lateArrivalEmail;
    setLateAlertEnabled(cfg?.enabled ?? true);
    setLateAlertCcSelf(cfg?.ccSelf ?? true);
    setLateAlertCcEmails((cfg?.ccEmails ?? []).join(", "));
  }, [settings?.attendancePolicy?.lateArrivalEmail]);

  useEffect(() => {
    apiRequest<Array<{ month: string; isLocked: boolean }>>("/attendance/periods")
      .then((periods) => {
        const match = periods.find((p) => p.month === currentMonth);
        if (match) setPeriodLocked(match.isLocked);
      })
      .catch(() => {});
  }, [currentMonth]);

  const handleSavePolicy = () => {
    updateSettings({
      dailyStandardHours: Number(standardHours),
    });
    toast.success("Attendance standard hours saved.");
  };

  const workingLastSats = useMemo(() => getWorkingLastSaturdays(settings), [settings]);
  const [customMonth, setCustomMonth] = useState(currentMonth);

  const upcomingLastSaturdays = useMemo(() => {
    const now = new Date();
    const list: string[] = [];
    for (let offset = -1; offset <= 4; offset++) {
      const dt = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const sat = getLastSaturdayOfMonthStr(dt.getFullYear(), dt.getMonth());
      if (sat) list.push(sat);
    }
    if (customMonth && /^\d{4}-\d{2}$/.test(customMonth)) {
      const [cy, cm] = customMonth.split("-").map(Number);
      const customSat = getLastSaturdayOfMonthStr(cy, cm - 1);
      if (customSat && !list.includes(customSat)) list.push(customSat);
    }
    for (const d of workingLastSats) {
      if (!list.includes(d)) list.push(d);
    }
    return Array.from(new Set(list)).sort();
  }, [customMonth, workingLastSats]);

  const handleToggleLastSaturday = (satDate: string) => {
    const isWorking = workingLastSats.includes(satDate);
    const nextList = isWorking
      ? workingLastSats.filter((d) => d !== satDate)
      : [...workingLastSats, satDate].sort();
    updateSettings({
      attendancePolicy: {
        ...(settings?.attendancePolicy ?? {}),
        workingLastSaturdays: nextList,
      },
    });
  };

  const handleSaveLateAlertSettings = () => {
    const parsedCc = lateAlertCcEmails
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const invalid = parsedCc.find((e) => !e.includes("@"));
    if (invalid) {
      toast.error(`Invalid CC email address: "${invalid}"`);
      return;
    }

    updateSettings({
      attendancePolicy: {
        ...(settings?.attendancePolicy ?? {}),
        lateArrivalEmail: {
          enabled: lateAlertEnabled,
          ccSelf: lateAlertCcSelf,
          ccEmails: Array.from(new Set(parsedCc)),
        },
      },
    });
  };

  const handleSendTestLateAlert = async () => {
    setSendingTest(true);
    try {
      const res = await apiRequest<{ recipient: string; mode: string }>("/attendance/late-alert/test", {
        method: "POST",
        body: JSON.stringify(testEmailTo.trim() ? { to: testEmailTo.trim() } : {}),
      });
      toast.success(`Test late arrival email sent to ${res.recipient} (${res.mode}).`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to send test late arrival email.");
    } finally {
      setSendingTest(false);
    }
  };

  const handleTogglePeriodLock = async () => {
    const nextLocked = !periodLocked;
    try {
      await apiRequest(`/attendance/periods/${currentMonth}/lock`, {
        method: "POST",
        body: JSON.stringify({ isLocked: nextLocked }),
      });
      setPeriodLocked(nextLocked);
      toast.info(
        nextLocked
          ? `Attendance period (${currentMonth}) locked for payroll finalization.`
          : `Attendance period (${currentMonth}) reopened for authorized corrections.`
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to update attendance period lock.");
    } finally {
      setShowLockConfirm(false);
    }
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

      {/* Last Saturday Working / Off Override Card */}
      <div className="bg-white p-4 rounded-card border border-surface-border shadow-card space-y-3 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#1F8476]" />
              <span className="font-semibold text-text-primary">
                Last Saturday Schedule (Off by Default · Working Override)
              </span>
            </div>
            <p className="text-[11px] text-text-secondary">
              Every month&apos;s Last Saturday is treated as a Weekly Off (Holiday) for all employees. Mark any Last Saturday as{" "}
              <strong className="text-text-primary">Working (10:00 AM – 06:00 PM)</strong> if the office is open — changes reflect immediately for every employee.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] text-text-secondary">Pick Month:</span>
            <input
              type="month"
              value={customMonth}
              onChange={(e) => setCustomMonth(e.target.value)}
              className="h-8 px-2 rounded-lg border border-surface-border text-xs font-mono bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
          {upcomingLastSaturdays.map((satDate) => {
            const isWorking = workingLastSats.includes(satDate);
            return (
              <div
                key={satDate}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                  isWorking
                    ? "bg-emerald-50/50 border-emerald-200"
                    : "bg-[#F7F9FB] border-surface-border"
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-text-primary truncate">{formatDate(satDate)}</div>
                  <div className="text-[10px] mt-0.5">
                    {isWorking ? (
                      <span className="text-emerald-700 font-semibold">Working (10:00 – 18:00)</span>
                    ) : (
                      <span className="text-text-secondary">Last Sat · Weekly Off</span>
                    )}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={isWorking ? "outline" : "primary"}
                  onClick={() => handleToggleLastSaturday(satDate)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  {isWorking ? "Set as Off" : "Make Working"}
                </Button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Late Arrival Email Alerts Card */}
      <div className="bg-white p-4 rounded-card border border-surface-border shadow-card space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#1F8476]" />
              <span className="font-semibold text-text-primary">
                Late Arrival Email Notifications
              </span>
              <Badge variant={lateAlertEnabled ? "success" : "neutral"} size="sm" dot>
                {lateAlertEnabled ? "Active" : "Paused"}
              </Badge>
            </div>
            <p className="text-[11px] text-text-secondary">
              Automatically emails employees when their first punch-in of the day falls{" "}
              <strong className="text-text-primary">{lateWindowSummary}</strong> (IST), always read live from each employee&apos;s assigned Shift Policy (start time, day-wise schedule, grace buffer, and late-mark limit). Weekly offs, holidays, approved leaves, and punches past the late-mark limit are skipped.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLateAlertEnabled((v) => !v)}
            aria-label="Toggle late arrival email notifications"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
              lateAlertEnabled ? "bg-[#A3E635]" : "bg-gray-200"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                lateAlertEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-surface-border">
          <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-surface-border bg-gray-50/60 cursor-pointer">
            <input
              type="checkbox"
              checked={lateAlertCcSelf}
              onChange={(e) => setLateAlertCcSelf(e.target.checked)}
              className="mt-0.5 rounded w-4 h-4 accent-[#111312]"
            />
            <div>
              <span className="font-semibold text-text-primary block">
                CC our own HR mailbox
              </span>
              <span className="text-[11px] text-text-secondary">
                Copies the connected Outlook sender mailbox (or default sender email). No BCC recipients are added.
              </span>
            </div>
          </label>

          <div className="space-y-1">
            <label className="font-semibold text-text-primary block">
              Additional CC Emails (optional)
            </label>
            <input
              type="text"
              value={lateAlertCcEmails}
              onChange={(e) => setLateAlertCcEmails(e.target.value)}
              placeholder="e.g. hr@gryphonacademy.co.in"
              className="w-full h-8 px-2.5 rounded-input border border-surface-border focus:outline-none focus:border-brand-primary text-xs"
            />
            <span className="text-[11px] text-text-secondary block">
              Comma-separated. Leave blank to only CC the sender mailbox above.
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-surface-border">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <input
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="Recipient for test preview (defaults to your email)"
              className="flex-1 h-8 px-2.5 rounded-input border border-surface-border focus:outline-none focus:border-brand-primary text-xs"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={handleSendTestLateAlert}
              disabled={sendingTest}
              className="h-8 text-xs font-medium shrink-0"
              leftIcon={<Send className="w-3.5 h-3.5" />}
            >
              {sendingTest ? "Sending..." : "Send Test"}
            </Button>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={handleSaveLateAlertSettings}
            className="h-8 text-xs font-medium shrink-0"
            leftIcon={<Save className="w-3.5 h-3.5" />}
          >
            Save Alert Settings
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
