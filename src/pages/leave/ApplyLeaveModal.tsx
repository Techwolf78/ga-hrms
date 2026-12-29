import React, { useState, useMemo, useRef, useEffect } from "react";
import { Paperclip, X, AlertCircle } from "lucide-react";
import { Modal } from "../../components/ui/Modal";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { useHrms } from "../../lib/hrmsContext";
import { apiRequest, getAuthToken } from "../../lib/apiClient";
import {
  calculateWorkingDays,
  checkSandwichLeave,
  isHolidayApplicableToEmployee,
} from "../../lib/holidayUtils";
import { useAuth } from "../../lib/authContext";
import { useToast } from "../../lib/toastContext";
import { cn } from "../../lib/utils";

export interface ApplyLeaveModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type LeaveDuration = "FULL_DAY" | "FIRST_HALF" | "SECOND_HALF";

interface UploadedFile {
  name: string;
  size: number;
  url?: string;
}

export function ApplyLeaveModal({ isOpen, onClose }: ApplyLeaveModalProps) {
  const {
    leaveTypes,
    leaveBalances,
    employees,
    holidays,
    settings,
    applyLeave,
    leaveRequests,
    uploadDocument,
  } = useHrms();
  const { user } = useAuth();
  useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const getTodayStr = () => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  const todayStr = getTodayStr();

  // State
  const [employeeId, setEmployeeId] = useState(
    user?.employeeId || employees[0]?.id || "EMP-1001",
  );
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id || "lt-cl");
  const [duration, setDuration] = useState<LeaveDuration>("FULL_DAY");
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [reason, setReason] = useState("");
  const [attachment, setAttachment] = useState<UploadedFile | null>(null);

  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmDiscard, setShowConfirmDiscard] = useState(false);

  useEffect(() => {
    if (user?.employeeId) {
      setEmployeeId(user.employeeId);
    }
  }, [user]);

  const selectedPolicy = useMemo(() => {
    return leaveTypes.find((t) => t.id === leaveTypeId) || leaveTypes[0];
  }, [leaveTypes, leaveTypeId]);

  // Quota calculation (prefer live DB leaveBalances; fallback to annualQuota - approved - pending)
  const { availableQuota } = useMemo(() => {
    if (!selectedPolicy) return { availableQuota: 0 };
    const dbBalance = leaveBalances.find(
      (b) =>
        b.leaveTypeId === selectedPolicy.id &&
        (!b.employeeId || b.employeeId === employeeId),
    );
    if (dbBalance && typeof dbBalance.available === "number") {
      const isEl = (selectedPolicy.code || "").toUpperCase() === "EL";
      return { availableQuota: isEl ? dbBalance.available : Math.max(0, dbBalance.available) };
    }
    const usedOrPending = leaveRequests
      .filter(
        (l) =>
          l.employeeId === employeeId &&
          l.leaveTypeId === selectedPolicy.id &&
          (l.status === "APPROVED" || l.status === "PENDING"),
      )
      .reduce((sum, l) => sum + (l.days || 0), 0);
    return { availableQuota: Math.max(0, selectedPolicy.annualQuota - usedOrPending) };
  }, [leaveBalances, leaveRequests, employeeId, selectedPolicy]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === employeeId) ?? null,
    [employees, employeeId],
  );

  const isInProbation = useMemo(() => {
    if (!selectedEmployee) return false;
    if (selectedEmployee.status === "PROBATION") return true;
    if (!selectedEmployee.joiningDate || !fromDate) return false;
    const join = new Date(selectedEmployee.joiningDate);
    const asOf = new Date(fromDate);
    if (isNaN(join.getTime()) || isNaN(asOf.getTime())) return false;
    const diffDays = Math.floor(
      (asOf.getTime() - join.getTime()) / (1000 * 60 * 60 * 24),
    );
    return diffDays < 90;
  }, [selectedEmployee, fromDate]);

  // Working days calculation (excludes weekends and applicable published public holidays)
  const workingLastSats = settings?.attendancePolicy?.workingLastSaturdays ?? [];
  const { requestedDays, excludedHolidays, isSandwich } = useMemo(() => {
    const sandwich = checkSandwichLeave(fromDate, workingLastSats);
    if (duration !== "FULL_DAY") {
      return { requestedDays: 0.5, excludedHolidays: [], isSandwich: sandwich };
    }
    const { workingDays, excludedHolidays: excluded } = calculateWorkingDays(
      fromDate,
      toDate,
      holidays,
      selectedEmployee,
      workingLastSats,
    );
    return {
      requestedDays: workingDays,
      excludedHolidays: excluded,
      isSandwich: sandwich,
    };
  }, [duration, fromDate, toDate, holidays, selectedEmployee, workingLastSats]);

  const projectedBalance = availableQuota - requestedDays;

  const isOhType = selectedPolicy?.code?.toUpperCase() === "OH";
  const matchingOptionalHoliday = useMemo(
    () =>
      isOhType && duration === "FULL_DAY" && fromDate === toDate
        ? holidays.find(
            (h) =>
              h.date === fromDate &&
              h.isOptional &&
              (h.status ?? "PUBLISHED") === "PUBLISHED" &&
              (!selectedEmployee || isHolidayApplicableToEmployee(h, selectedEmployee))
          )
        : null,
    [isOhType, duration, fromDate, toDate, holidays, selectedEmployee]
  );
  const isInvalidOhDate = isOhType && !matchingOptionalHoliday;

  useEffect(() => {
    if (isOhType) {
      if (duration !== "FULL_DAY") setDuration("FULL_DAY");
      if (toDate !== fromDate) setToDate(fromDate);
    }
  }, [isOhType, duration, fromDate, toDate]);

  const dateAvailability = useMemo(() => {
    const effectiveTo = duration === "FULL_DAY" ? toDate : fromDate;
    const overlapping = leaveRequests.filter(
      (l) =>
        l.employeeId === employeeId &&
        l.status !== "REJECTED" &&
        l.fromDate <= effectiveTo &&
        l.toDate >= fromDate,
    );

    const hasFullDay = overlapping.some((l) => !l.isHalfDay);
    const hasFirstHalf = overlapping.some(
      (l) => l.isHalfDay && l.halfDaySession === "MORNING",
    );
    const hasSecondHalf = overlapping.some(
      (l) => l.isHalfDay && l.halfDaySession === "AFTERNOON",
    );

    const canApplyFullDay = !hasFullDay && !hasFirstHalf && !hasSecondHalf;
    const canApplyFirstHalf = !hasFullDay && !hasFirstHalf;
    const canApplySecondHalf = !hasFullDay && !hasSecondHalf;
    const isFullyBlocked =
      !canApplyFullDay && !canApplyFirstHalf && !canApplySecondHalf;

    let notice = "";
    if (isFullyBlocked) {
      notice = "Leave already applied for this date (Pending/Approved).";
    } else if (hasFirstHalf && !hasSecondHalf) {
      notice = "First Half already applied — only Second Half is available.";
    } else if (hasSecondHalf && !hasFirstHalf) {
      notice = "Second Half already applied — only First Half is available.";
    }

    return {
      canApplyFullDay,
      canApplyFirstHalf,
      canApplySecondHalf,
      isFullyBlocked,
      notice,
    };
  }, [leaveRequests, employeeId, fromDate, toDate, duration]);

  useEffect(() => {
    if (duration === "FULL_DAY" && !dateAvailability.canApplyFullDay) {
      if (dateAvailability.canApplySecondHalf) {
        setDuration("SECOND_HALF");
        setToDate(fromDate);
      } else if (dateAvailability.canApplyFirstHalf) {
        setDuration("FIRST_HALF");
        setToDate(fromDate);
      }
    } else if (
      duration === "FIRST_HALF" &&
      !dateAvailability.canApplyFirstHalf &&
      dateAvailability.canApplySecondHalf
    ) {
      setDuration("SECOND_HALF");
    } else if (
      duration === "SECOND_HALF" &&
      !dateAvailability.canApplySecondHalf &&
      dateAvailability.canApplyFirstHalf
    ) {
      setDuration("FIRST_HALF");
    }
  }, [dateAvailability, duration, fromDate]);

  const selectedPolicyCode = (selectedPolicy?.code || "").toUpperCase();
  const targetYearPrefix = (fromDate || todayStr).slice(0, 4);
  const elInstancesThisYear = useMemo(() => {
    if (selectedPolicyCode !== "EL" || !selectedPolicy) return 0;
    return leaveRequests.filter(
      (l) =>
        l.employeeId === employeeId &&
        l.leaveTypeId === selectedPolicy.id &&
        l.status !== "REJECTED" &&
        !(l.reason || "").startsWith("Mandatory Holiday EL Deduction") &&
        l.fromDate.startsWith(targetYearPrefix),
    ).length;
  }, [leaveRequests, employeeId, selectedPolicy, selectedPolicyCode, targetYearPrefix]);

  const maxOhAllowed = selectedPolicy?.annualQuota && selectedPolicy.annualQuota > 0 ? selectedPolicy.annualQuota : 2;
  const ohUsedThisYear = useMemo(() => {
    if (!isOhType || !selectedPolicy) return 0;
    return leaveRequests
      .filter(
        (l) =>
          l.employeeId === employeeId &&
          l.leaveTypeId === selectedPolicy.id &&
          l.status !== "REJECTED" &&
          l.fromDate.startsWith(targetYearPrefix),
      )
      .reduce((sum, l) => sum + (l.days || 1), 0);
  }, [isOhType, selectedPolicy, leaveRequests, employeeId, targetYearPrefix]);

  const isOhLimitReached = isOhType && ohUsedThisYear + requestedDays > maxOhAllowed;
  const isProbationBlocked =
    isInProbation && selectedPolicyCode !== "LWP" && selectedPolicyCode !== "LOP" && selectedPolicyCode !== "TOUR";
  const isClLimitExceeded = selectedPolicyCode === "CL" && requestedDays > 2;
  const isElInstanceLimitReached =
    selectedPolicyCode === "EL" && elInstancesThisYear >= 2;
  const isElMinDaysNotMet =
    selectedPolicyCode === "EL" && requestedDays > 0 && requestedDays < 3;
  const isElMaxDaysExceeded = selectedPolicyCode === "EL" && requestedDays > 12;
  const isSlMedicalCertMissing =
    selectedPolicyCode === "SL" && requestedDays > 2 && !attachment;
  const isZeroWorkingDays = requestedDays <= 0;
  const isInsufficientBalance = Boolean(
    selectedPolicy?.isPaid && selectedPolicyCode !== "TOUR" && requestedDays > 0 && projectedBalance < 0,
  );
  const isDurationConflict =
    dateAvailability.isFullyBlocked ||
    (duration === "FULL_DAY" && !dateAvailability.canApplyFullDay) ||
    (duration === "FIRST_HALF" && !dateAvailability.canApplyFirstHalf) ||
    (duration === "SECOND_HALF" && !dateAvailability.canApplySecondHalf);

  const isDirty = useMemo(() => {
    return (
      reason.trim().length > 0 ||
      attachment !== null ||
      fromDate !== todayStr ||
      duration !== "FULL_DAY"
    );
  }, [reason, attachment, fromDate, duration, todayStr]);

  const handleClose = () => {
    if (isDirty) {
      setShowConfirmDiscard(true);
    } else {
      resetAndClose();
    }
  };

  const resetAndClose = () => {
    setReason("");
    setAttachment(null);
    setDuration("FULL_DAY");
    setFromDate(todayStr);
    setToDate(todayStr);
    setErrorMessage("");
    setIsSubmitting(false);
    onClose();
  };

  const handleFromDateChange = (val: string) => {
    setFromDate(val);
    setErrorMessage("");
    if (duration !== "FULL_DAY" || toDate < val) {
      setToDate(val);
    }
  };

  const handleToDateChange = (val: string) => {
    if (val < fromDate) {
      setErrorMessage("End date cannot be earlier than start date.");
    } else {
      setErrorMessage("");
    }
    setToDate(val);
  };

  const handleDurationChange = (type: LeaveDuration) => {
    setDuration(type);
    if (type !== "FULL_DAY") {
      setToDate(fromDate);
    }
    setErrorMessage("");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage("Attachment size exceeds 5MB limit.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setAttachment({
          name: file.name,
          size: file.size,
          url: typeof reader.result === "string" ? reader.result : undefined,
        });
      };
      reader.readAsDataURL(file);
      setErrorMessage("");
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (dateAvailability.isFullyBlocked) {
      setErrorMessage("Leave already applied for this date.");
      return;
    }

    if (isDurationConflict) {
      setErrorMessage(
        dateAvailability.notice ||
          "Selected leave duration is not available for this date.",
      );
      return;
    }

    if (!reason.trim()) {
      setErrorMessage("Please enter a brief reason for your leave.");
      return;
    }

    if (duration === "FULL_DAY" && toDate < fromDate) {
      setErrorMessage("End date cannot be earlier than start date.");
      return;
    }

    if (isInvalidOhDate) {
      setErrorMessage(
        "Optional Holiday (OH) can only be applied for a single published Optional Holiday date."
      );
      return;
    }

    if (isOhLimitReached) {
      setErrorMessage(
        `Optional Holiday limit reached (${ohUsedThisYear}/${maxOhAllowed} used in ${targetYearPrefix}). Max ${maxOhAllowed} optional holidays allowed per employee per year.`
      );
      return;
    }

    if (isZeroWorkingDays) {
      setErrorMessage("Selected dates fall only on weekends or public holidays (0 working days).");
      return;
    }

    if (isProbationBlocked) {
      setErrorMessage("You are in probation. Paid leaves cannot be used until probation ends — only LWP can be applied.");
      return;
    }

    if (isElInstanceLimitReached) {
      setErrorMessage("Earned Leave can only be availed in 2 instances per calendar year.");
      return;
    }

    if (isElMinDaysNotMet) {
      setErrorMessage("Earned Leave must be applied for at least 3 days.");
      return;
    }

    if (isElMaxDaysExceeded) {
      setErrorMessage("Earned Leave cannot exceed 12 days in one instance.");
      return;
    }

    if (isInsufficientBalance) {
      setErrorMessage(`Insufficient ${selectedPolicy?.name || "leave"} balance. Available: ${availableQuota} day(s), Requested: ${requestedDays}.`);
      return;
    }

    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const isHalf = duration !== "FULL_DAY";
      const session =
        duration === "FIRST_HALF"
          ? "MORNING"
          : duration === "SECOND_HALF"
            ? "AFTERNOON"
            : undefined;

      let uploadedAttachmentUrl: string | undefined;
      if (attachment) {
        if (attachment.url && getAuthToken()) {
          try {
            const uploaded = await apiRequest<{ id: string; url: string }>(
              "/leaves/attachments/upload",
              {
                method: "POST",
                body: JSON.stringify({
                  employeeId,
                  fileName: attachment.name,
                  mimeType: "application/octet-stream",
                  dataUrl: attachment.url,
                }),
              },
            );
            uploadedAttachmentUrl = uploaded?.url;
          } catch {
            // Non-blocking: local metadata record still saved
          }
        }
        if (uploadedAttachmentUrl) {
          uploadDocument(
            {
              employeeId,
              title: `Leave Support - ${attachment.name}`,
              category: "OTHER",
              fileSize: formatFileSize(attachment.size),
              fileType: attachment.name.split(".").pop()?.toUpperCase() || "PDF",
              r2Key: uploadedAttachmentUrl,
            },
            { silent: true },
          );
        }
      }

      await applyLeave({
        employeeId,
        leaveTypeId: selectedPolicy?.id || leaveTypeId,
        fromDate,
        toDate: isHalf ? fromDate : toDate,
        days: requestedDays,
        isHalfDay: isHalf,
        halfDaySession: session,
        reason: reason.trim(),
        attachmentUrl: uploadedAttachmentUrl,
      });

      resetAndClose();
    } catch (err: any) {
      const msg =
        err?.message || "Failed to submit leave request. Please check your details and try again.";
      setErrorMessage(msg);
      setIsSubmitting(false);
    }
  };

  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        size="md"
        title="Apply for Leave"
        description="Submit a leave request for manager review and approval."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {isInvalidOhDate && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
              Optional Holiday (OH) can only be applied on a single published Optional Holiday date applicable to your location. Check the Holiday Calendar for available dates.
            </div>
          )}
          {isOhLimitReached && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Optional Holiday Limit Reached:</strong> Each employee can avail a maximum of{" "}
                {maxOhAllowed} Optional Holidays per calendar year ({ohUsedThisYear}/{maxOhAllowed} already
                used or requested in {targetYearPrefix}).
              </span>
            </div>
          )}
          {excludedHolidays.length > 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Public Holiday Excluded:</strong>{" "}
                {excludedHolidays.map((h) => h.name).join(", ")} (not deducted
                from leave balance).
              </span>
            </div>
          )}

          {isSandwich && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Sandwich Leave Policy (2027):</strong> Leave starting on
                the Monday immediately following a Last Saturday Off includes
                the weekend off days.
              </span>
            </div>
          )}

          {isInProbation && selectedPolicyCode !== "LWP" && selectedPolicyCode !== "LOP" && selectedPolicyCode !== "TOUR" && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>You are in probation:</strong> Leave balances (EL/CL/SL)
                continue to credit, but you cannot use paid leaves until your
                probation period ends — only LWP can be applied.
              </span>
            </div>
          )}

          {selectedPolicy?.code === "CL" && requestedDays > 2 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Casual Leave Limit:</strong> CL can be availed for a
                maximum of 2 days at a time.
              </span>
            </div>
          )}

          {selectedPolicy?.code === "SL" && requestedDays > 2 && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Medical Certificate Required:</strong> A medical
                certificate is mandatory for Sick Leave exceeding 2 days.
              </span>
            </div>
          )}

          {isElInstanceLimitReached && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Earned Leave Limit Reached:</strong> Earned Leave can
                only be availed in 2 instances per calendar year (
                {elInstancesThisYear}/2 used in {targetYearPrefix}).
              </span>
            </div>
          )}

          {isElMinDaysNotMet && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Earned Leave Minimum 3 Days:</strong> Earned Leave
                cannot be applied for less than 3 days (selected: {requestedDays}{" "}
                day{requestedDays === 1 ? "" : "s"}).
              </span>
            </div>
          )}

          {isElMaxDaysExceeded && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Earned Leave Cap:</strong> Earned Leave cannot exceed
                12 days in one instance.
              </span>
            </div>
          )}

          {isInsufficientBalance && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Insufficient Balance:</strong> Available{" "}
                {selectedPolicy?.name || "leave"} balance is {availableQuota}{" "}
                day(s), but you requested {requestedDays} day(s). You may apply
                for LWP instead.
              </span>
            </div>
          )}

          {isZeroWorkingDays && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>0 Working Days Selected:</strong> The chosen date range
                falls entirely on weekends or public holidays.
              </span>
            </div>
          )}

          {errorMessage && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Admin employee selector */}
          {isAdmin && employees.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-[#1B2430] mb-1">
                Applying on behalf of
              </label>
              <select
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:outline-none focus:border-[#111312] transition-all"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.firstName} {emp.lastName} ({emp.employeeCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Leave Type Selector (Segmented Cards) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#1B2430]">
              Leave Type <span className="text-[#C62828]">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(() => {
                const aelType = leaveTypes.find(
                  (t) =>
                    t.code === "AEL" ||
                    t.name.toLowerCase().includes("accumulated"),
                );
                const aelUsed = aelType
                  ? leaveRequests
                      .filter(
                        (l) =>
                          (l.employeeId === employeeId ||
                            l.employeeId === user?.employeeId) &&
                          l.leaveTypeId === aelType.id &&
                          l.status === "APPROVED",
                      )
                      .reduce((sum, l) => sum + (l.days || 0), 0)
                  : 0;
                const aelRemaining = aelType
                  ? Math.max(0, aelType.annualQuota - aelUsed)
                  : 0;

                return leaveTypes
                  .filter(
                    (t) =>
                      t.code !== "AEL" &&
                      !t.name.toLowerCase().includes("accumulated"),
                  )
                  .map((type) => {
                  const isSelected = type.id === selectedPolicy?.id;
                  const used = leaveRequests
                    .filter(
                      (l) =>
                        (l.employeeId === employeeId ||
                          l.employeeId === user?.employeeId) &&
                        l.leaveTypeId === type.id &&
                        l.status === "APPROVED",
                    )
                    .reduce((sum, l) => sum + (l.days || 0), 0);
                  const bal = (leaveBalances ?? []).find(
                    (b: any) =>
                      (!b.employeeId || b.employeeId === employeeId) &&
                      b.leaveTypeId === type.id,
                  ) as any;
                  const accEl = bal?.accumulated ?? 0;
                  const curEl = Math.max(
                    0,
                    (bal?.allocated ?? type.annualQuota) -
                      (bal?.used ?? used) -
                      (bal?.pending ?? 0),
                  );
                  const remaining =
                    type.code === "EL" ? accEl + curEl : Math.max(0, (bal?.available ?? type.annualQuota - used));
                  const isElBlocked = false;

                  return (
                    <button
                      key={type.id}
                      type="button"
                      disabled={isElBlocked}
                      title={
                        isElBlocked
                          ? "Use your Accumulated Earned Leave (AEL) balance before applying for EL."
                          : undefined
                      }
                      onClick={() => {
                        if (!isElBlocked) setLeaveTypeId(type.id);
                      }}
                      className={cn(
                        "p-2.5 rounded-xl border text-left transition-all",
                        isElBlocked
                          ? "border-[#DDE3EA] bg-gray-50 text-[#9AA4B2] opacity-60 cursor-not-allowed"
                          : isSelected
                            ? "border-[#111312] bg-[#A3E635] text-[#111312] shadow-xs font-semibold ring-2 ring-[#111312]/20"
                            : "border-[#DDE3EA] bg-white text-[#1B2430] hover:border-[#80B6A1] hover:bg-[#F7F9FB]",
                      )}
                    >
                      <div className="text-xs font-semibold truncate">
                        {type.name}
                      </div>
                      <div
                        className={cn(
                          "text-[11px] mt-0.5",
                          isElBlocked
                            ? "text-[#B06000]"
                            : isSelected
                              ? "text-emerald-100"
                              : "text-[#697586]",
                        )}
                      >
                        {type.code === "EL"
                          ? `Acc: ${accEl}d · Cur: ${curEl}d`
                          : `${remaining}d left`}
                      </div>
                    </button>
                  );
                });
              })()}
            </div>
          </div>

          {/* Duration Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#1B2430]">
              Duration <span className="text-[#C62828]">*</span>
            </label>
            <div className="grid grid-cols-3 p-1 bg-[#F0F4F8] rounded-xl gap-1 text-xs">
              <button
                type="button"
                disabled={!dateAvailability.canApplyFullDay}
                onClick={() => handleDurationChange("FULL_DAY")}
                className={cn(
                  "py-1.5 rounded-lg transition-all text-center",
                  !dateAvailability.canApplyFullDay
                    ? "opacity-40 cursor-not-allowed text-[#697586]"
                    : duration === "FULL_DAY"
                      ? "bg-white text-[#111312] shadow-xs font-bold"
                      : "text-[#697586] hover:text-[#1B2430]",
                )}
              >
                Full Day
              </button>
              <button
                type="button"
                disabled={!dateAvailability.canApplyFirstHalf || isOhType}
                onClick={() => handleDurationChange("FIRST_HALF")}
                className={cn(
                  "py-1.5 rounded-lg transition-all text-center",
                  !dateAvailability.canApplyFirstHalf || isOhType
                    ? "opacity-40 cursor-not-allowed text-[#697586]"
                    : duration === "FIRST_HALF"
                      ? "bg-white text-[#111312] shadow-xs font-bold"
                      : "text-[#697586] hover:text-[#1B2430]",
                )}
              >
                First Half
              </button>
              <button
                type="button"
                disabled={!dateAvailability.canApplySecondHalf || isOhType}
                onClick={() => handleDurationChange("SECOND_HALF")}
                className={cn(
                  "py-1.5 rounded-lg transition-all text-center",
                  !dateAvailability.canApplySecondHalf || isOhType
                    ? "opacity-40 cursor-not-allowed text-[#697586]"
                    : duration === "SECOND_HALF"
                      ? "bg-white text-[#111312] shadow-xs font-bold"
                      : "text-[#697586] hover:text-[#1B2430]",
                )}
              >
                Second Half
              </button>
            </div>
            {dateAvailability.notice && (
              <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                {dateAvailability.notice}
              </p>
            )}
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#1B2430] mb-1">
                From Date <span className="text-[#C62828]">*</span>
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => handleFromDateChange(e.target.value)}
                required
                className="w-full h-9 px-3 text-xs bg-white border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:outline-none focus:border-[#111312] transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1B2430] mb-1">
                To Date <span className="text-[#C62828]">*</span>
              </label>
              <input
                type="date"
                value={duration === "FULL_DAY" && !isOhType ? toDate : fromDate}
                onChange={(e) => handleToDateChange(e.target.value)}
                disabled={duration !== "FULL_DAY" || isOhType}
                required
                className={cn(
                  "w-full h-9 px-3 text-xs border rounded-xl focus:outline-none transition-all",
                  duration !== "FULL_DAY" || isOhType
                    ? "bg-[#F7F9FB] border-[#DDE3EA] text-[#697586] cursor-not-allowed"
                    : "bg-white border-[#DDE3EA] text-[#1B2430] focus:border-[#111312]",
                )}
              />
            </div>
          </div>

          {/* Compact summary */}
          <div className="flex items-center justify-between text-xs py-2 px-3 bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl">
            <span className="text-[#697586]">
              Duration:{" "}
              <strong className="text-[#1B2430] font-semibold">
                {requestedDays} {requestedDays === 1 ? "day" : "days"}
              </strong>
            </span>
            <span className="text-[#DDE3EA]">•</span>
            <span className="text-[#697586]">
              Available:{" "}
              <strong className="text-[#1B2430] font-semibold">
                {availableQuota} days
              </strong>
            </span>
            <span className="text-[#DDE3EA]">•</span>
            <span
              className={cn(
                projectedBalance < 0
                  ? "text-[#C62828] font-semibold"
                  : "text-[#697586]",
              )}
            >
              Remaining:{" "}
              <strong
                className={
                  projectedBalance < 0 ? "text-[#C62828]" : "text-[#1B2430]"
                }
              >
                {projectedBalance} days
              </strong>
              {projectedBalance < 0 && " (Exceeded)"}
            </span>
          </div>

          {/* Reason */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#1B2430]">
                Reason <span className="text-[#C62828]">*</span>
              </label>
              <span className="text-[11px] text-[#697586]">
                {reason.length}/250
              </span>
            </div>
            <textarea
              value={reason}
              onChange={(e) => {
                if (e.target.value.length <= 250) setReason(e.target.value);
              }}
              placeholder="Brief reason for your absence..."
              rows={2}
              className="w-full p-2.5 text-xs bg-white border border-[#DDE3EA] rounded-xl text-[#1B2430] placeholder-[#697586] focus:outline-none focus:border-[#111312] resize-none transition-all"
              required
            />
          </div>

          {/* Supporting Document (Optional) */}
          <div>
            {attachment ? (
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-xs">
                <div className="flex items-center gap-2 truncate">
                  <Paperclip className="w-3.5 h-3.5 text-[#697586] shrink-0" />
                  <span className="font-semibold text-[#1B2430] truncate">
                    {attachment.name}
                  </span>
                  <span className="text-[#697586] shrink-0">
                    ({formatFileSize(attachment.size)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="text-[#697586] hover:text-[#1B2430] p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 text-xs transition-colors ${
                  selectedPolicy?.code === "SL" && requestedDays > 2
                    ? "text-rose-600 font-semibold hover:text-rose-700"
                    : "text-[#697586] hover:text-[#1B2430]"
                }`}
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>
                  {selectedPolicy?.code === "SL" && requestedDays > 2
                    ? "Attach medical certificate * (required)"
                    : "Attach document (optional)"}
                </span>
              </button>
            )}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".pdf,.png,.jpg,.jpeg,.docx"
              className="hidden"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[#DDE3EA] flex items-center justify-end gap-2.5">
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="text-xs border-[#DDE3EA] rounded-xl"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              isLoading={isSubmitting}
              disabled={
                isSubmitting ||
                !reason.trim() ||
                (duration === "FULL_DAY" && toDate < fromDate) ||
                isZeroWorkingDays ||
                isDurationConflict ||
                isProbationBlocked ||
                isClLimitExceeded ||
                isElInstanceLimitReached ||
                isElMinDaysNotMet ||
                isElMaxDaysExceeded ||
                isInsufficientBalance ||
                isSlMedicalCertMissing ||
                isInvalidOhDate ||
                isOhLimitReached
              }
              className="text-xs bg-[#A3E635] hover:bg-[#BEF264] text-[#111312] rounded-xl shadow-xs"
            >
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Discard confirmation */}
      <ConfirmDialog
        isOpen={showConfirmDiscard}
        onClose={() => setShowConfirmDiscard(false)}
        onConfirm={() => {
          setShowConfirmDiscard(false);
          resetAndClose();
        }}
        title="Discard Draft?"
        description="Are you sure you want to discard your leave request? Your entered details will be lost."
        confirmText="Discard"
        cancelText="Keep Editing"
        variant="warning"
      />
    </>
  );
}
