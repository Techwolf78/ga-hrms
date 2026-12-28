import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Award, Download, Loader2, X } from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { useHrms } from "../../lib/hrmsContext";
import { useToast } from "../../lib/toastContext";
import { Employee } from "../../types/hrms";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";

interface ProbationLetterModalProps {
  employee: Employee | null;
  onClose: () => void;
  onGenerated: () => void;
}

function defaultProbationCompletionDate(joiningDate: string): string {
  const d = new Date(joiningDate);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  d.setDate(d.getDate() + 90);
  return d.toISOString().slice(0, 10);
}

export function ProbationLetterModal({
  employee,
  onClose,
  onGenerated,
}: ProbationLetterModalProps) {
  const { designations, refreshCoreData } = useHrms();
  const { success, error: showError } = useToast();

  const [completionDate, setCompletionDate] = useState("");
  const [designationId, setDesignationId] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!employee) return;
    setCompletionDate(employee.probationCompletedAt || defaultProbationCompletionDate(employee.joiningDate));
    setDesignationId(employee.designationId || "");
  }, [employee]);

  useEffect(() => {
    if (!employee || !completionDate) return;
    let cancelled = false;
    let objectUrl: string | null = null;

    setLoadingPreview(true);
    const params = new URLSearchParams({ completionDate });
    if (designationId) params.set("designationId", designationId);

    apiRequest<{ pdfBase64: string }>(
      `/employees/${employee.id}/probation-letter/preview?${params.toString()}`
    )
      .then((data) => {
        if (cancelled) return;
        const binary = atob(data.pdfBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: "application/pdf" });
        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setPdfUrl(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [employee, completionDate, designationId]);

  if (!employee) return null;

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await apiRequest<{
        pdfBase64: string;
        emailDelivery?: { sent: boolean; recipient?: string } | null;
      }>(`/employees/${employee.id}/probation-letter/generate`, {
        method: "POST",
        body: JSON.stringify({
          completionDate,
          designationId: designationId || undefined,
          sendEmail,
        }),
      });

      // Trigger local PDF download
      const binary = atob(res.pdfBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Probation_Completion_${employee.firstName}_${employee.lastName}.pdf`;
      a.click();
      URL.revokeObjectURL(url);

      success(
        res.emailDelivery?.sent
          ? `Probation confirmed & letter emailed to ${res.emailDelivery.recipient}.`
          : "Probation completion letter generated & employee confirmed as Active."
      );
      await refreshCoreData();
      onGenerated();
      onClose();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Failed to generate probation completion letter.");
    } finally {
      setGenerating(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl border border-[#E6E8EC] shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E8EC] bg-[#FAFBFD]">
          <div>
            <h3 className="text-base font-bold text-[#111312] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#65A30D]" />
              Probation Completion Letter
            </h3>
            <p className="text-xs text-[#68707D] mt-0.5">
              {employee.firstName} {employee.lastName} ({employee.employeeCode}) &bull; Joined{" "}
              {employee.joiningDate}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#68707D] hover:bg-[#F3F4F6] hover:text-[#111312]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-[#E6E8EC] bg-white">
          <Input
            label="Date of Completion"
            type="date"
            value={completionDate}
            onChange={(e) => setCompletionDate(e.target.value)}
            required
          />
          <div>
            <label className="block text-xs font-semibold text-[#374151] mb-1.5">
              Confirmed Designation
            </label>
            <select
              value={designationId}
              onChange={(e) => setDesignationId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#E6E8EC] text-sm text-[#111312] bg-white focus:outline-none focus:ring-2 focus:ring-[#A3E635]"
            >
              {designations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E] leading-relaxed">
            <strong>Confirming employee:</strong> Generating this letter updates the employee&apos;s status from{" "}
            <strong>Probation</strong> to <strong>Active</strong> and records the completion date. Leave balances are{" "}
            <strong>not</strong> modified automatically by this modal.
          </div>
          <label className="sm:col-span-2 flex items-center gap-2 text-xs text-[#374151] cursor-pointer">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="rounded border-[#D1D5DB]"
            />
            <span>Also email the Probation Completion Letter PDF to the employee</span>
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-[#F3F4F6] min-h-[320px]">
          {loadingPreview ? (
            <div className="h-72 flex flex-col items-center justify-center text-[#68707D] gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#111312]" />
              <span className="text-xs">Updating PDF preview...</span>
            </div>
          ) : pdfUrl ? (
            <iframe
              src={pdfUrl}
              title="Probation Completion Letter Preview"
              className="w-full h-[360px] rounded-lg border border-[#E6E8EC] bg-white"
            />
          ) : (
            <div className="h-72 flex items-center justify-center text-xs text-[#68707D]">
              Preview unavailable.
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 border-t border-[#E6E8EC] bg-white">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={generating}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleGenerate}
            disabled={generating || !completionDate}
            leftIcon={
              generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )
            }
          >
            {generating ? "Generating..." : "Confirm & Download Letter"}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

