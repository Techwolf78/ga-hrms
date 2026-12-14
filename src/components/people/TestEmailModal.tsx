import React, { useState } from "react";
import { Mail, Send, X, CheckCircle2, AlertCircle } from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { useToast } from "../../lib/toastContext";

interface TestEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TestEmailResponse {
  success: boolean;
  data?: {
    to: string;
    sent: boolean;
    mode: string;
    messageId?: string;
    reason?: string;
  };
  message?: string;
}

export function TestEmailModal({ isOpen, onClose }: TestEmailModalProps) {
  const { success, error: showError } = useToast();
  const [to, setTo] = useState("");
  const [fullName, setFullName] = useState("Developer Test");
  const [employeeCode, setEmployeeCode] = useState("GA-TEST");
  const [department, setDepartment] = useState("Information Technology");
  const [designation, setDesignation] = useState("Software Engineer");
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState<TestEmailResponse["data"] | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTo = to.trim();
    if (!trimmedTo) return;

    setIsSending(true);
    setResult(null);
    try {
      const res = await apiRequest<TestEmailResponse | NonNullable<TestEmailResponse["data"]>>("/employees/test-email", {
        method: "POST",
        body: JSON.stringify({
          to: trimmedTo,
          fullName: fullName.trim() || "Developer Test",
          employeeCode: employeeCode.trim() || "GA-TEST",
          department: department.trim() || "Information Technology",
          designation: designation.trim() || "Software Engineer",
        }),
      });
      const payload = "data" in res && res.data ? res.data : (res as NonNullable<TestEmailResponse["data"]>);
      setResult(payload ?? null);
      if (payload?.sent) {
        success(`Test email sent to ${trimmedTo} (${payload.mode})`);
      } else {
        showError(payload?.reason || "Failed to send test email");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send test email";
      showError(msg);
      setResult({ to: trimmedTo, sent: false, mode: "error", reason: msg });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6E8EC] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E8EC]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#F7F8FA] border border-[#E6E8EC] flex items-center justify-center">
              <Mail className="w-4 h-4 text-[#111312]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#111312]">Send Test Email</h2>
              <p className="text-xs text-[#68707D]">Preview the onboarding invite email in your inbox</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#68707D] hover:text-[#111312] hover:bg-[#F7F8FA] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#111312] mb-1">
              Developer / Recipient Email <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="developer@gryphonacademy.co.in"
              className="w-full h-9 px-3 text-xs bg-white border border-[#E6E8EC] rounded-lg focus:outline-none focus:border-[#111312]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#111312] mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-[#E6E8EC] rounded-lg focus:outline-none focus:border-[#111312]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111312] mb-1">Employee Code</label>
              <input
                type="text"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-[#E6E8EC] rounded-lg focus:outline-none focus:border-[#111312]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#111312] mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-[#E6E8EC] rounded-lg focus:outline-none focus:border-[#111312]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111312] mb-1">Designation</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-[#E6E8EC] rounded-lg focus:outline-none focus:border-[#111312]"
              />
            </div>
          </div>

          {result && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                result.sent
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              {result.sent ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="font-medium">
                  {result.sent ? `Delivered via ${result.mode}` : "Delivery failed"}
                </p>
                {result.messageId && (
                  <p className="text-[11px] opacity-80 truncate">ID: {result.messageId}</p>
                )}
                {result.reason && <p className="text-[11px] opacity-90">{result.reason}</p>}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-medium text-[#68707D] hover:text-[#111312] bg-white border border-[#E6E8EC] rounded-full cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isSending || !to.trim()}
              className="h-9 px-4 text-xs font-medium text-white bg-[#111312] hover:bg-[#111312]/90 disabled:opacity-50 rounded-full inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? "Sending..." : "Send Test Email"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

