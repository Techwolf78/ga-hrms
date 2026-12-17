import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FileText, Mail, Send, CheckCircle2, Loader2, X } from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { useToast } from "../../lib/toastContext";
import { Employee } from "../../types/hrms";
import { Button } from "../../components/ui/Button";

interface OfferPreviewResponse {
  employeeId: string;
  recipientEmail: string | null;
  offerStatus: string;
  offer: {
    offerDate: string;
    candidateName: string;
    position: string;
    functionName: string;
    joiningDate: string;
    reportingManager: string;
    location: string;
    compensation: {
      fixedCtcAnnual: number;
      pliAnnual: number;
      pliPayoutMode: string;
      totalCtcAnnual: number;
    };
  };
  emailHtml: string;
  pdfBase64: string;
}

interface SendOfferLetterModalProps {
  employee: Employee | null;
  onClose: () => void;
  onSent: (employeeId: string) => void;
}

export function SendOfferLetterModal({ employee, onClose, onSent }: SendOfferLetterModalProps) {
  const { success, error: showError } = useToast();
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState<OfferPreviewResponse | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"pdf" | "email">("pdf");

  useEffect(() => {
    if (!employee) return;
    let revoked = false;
    let objectUrl: string | null = null;

    setLoading(true);
    setPreview(null);
    setPdfUrl(null);

    apiRequest<OfferPreviewResponse>(`/employees/${employee.id}/offer-letter/preview`)
      .then((data) => {
        if (revoked) return;
        setPreview(data);
        const binary = atob(data.pdfBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: "application/pdf" });
        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      })
      .catch((err) => {
        showError(err instanceof Error ? err.message : "Failed to load offer letter preview.");
      })
      .finally(() => {
        if (!revoked) setLoading(false);
      });

    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [employee, showError]);

  if (!employee) return null;

  const handleSend = async () => {
    setSending(true);
    try {
      const res = await apiRequest<{
        employeeId: string;
        offerStatus: string;
        emailDelivery?: { sent: boolean; recipient?: string; reason?: string };
      }>(`/employees/${employee.id}/offer-letter/send`, {
        method: "POST",
      });

      if (res.emailDelivery?.sent) {
        success(`Offer letter & PDF sent to ${res.emailDelivery.recipient}.`);
      } else {
        success(
          `Offer status updated to SENT. ${res.emailDelivery?.reason ? `(${res.emailDelivery.reason})` : ""}`
        );
      }
      onSent(employee.id);
      onClose();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Failed to send offer letter.");
    } finally {
      setSending(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl border border-[#E6E8EC] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E8EC] bg-[#FAFBFD]">
          <div>
            <h3 className="text-base font-bold text-[#111312]">
              Preview &amp; Send Offer Letter
            </h3>
            <p className="text-xs text-[#68707D] mt-0.5">
              Verify candidate details, terms, and Annexure 1 compensation before sending.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#68707D] hover:bg-[#F3F4F6] hover:text-[#111312]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {preview && (
          <div className="px-6 py-3 bg-[#F7F8FA] border-b border-[#E6E8EC] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[#68707D] block">Candidate</span>
              <span className="font-semibold text-[#111312]">{preview.offer.candidateName}</span>
            </div>
            <div>
              <span className="text-[#68707D] block">Recipient Email</span>
              <span className="font-semibold text-[#111312] truncate block">
                {preview.recipientEmail || "Missing Email"}
              </span>
            </div>
            <div>
              <span className="text-[#68707D] block">Position / DOJ</span>
              <span className="font-semibold text-[#111312]">
                {preview.offer.position} ({preview.offer.joiningDate})
              </span>
            </div>
            <div>
              <span className="text-[#68707D] block">Total CTC (Fixed + PLI)</span>
              <span className="font-bold text-[#15803D]">
                ₹{Math.round(preview.offer.compensation.totalCtcAnnual).toLocaleString("en-IN")} / yr
              </span>
            </div>
          </div>
        )}

        <div className="px-6 pt-3 flex items-center gap-2 border-b border-[#E6E8EC]">
          <button
            onClick={() => setActiveTab("pdf")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === "pdf"
                ? "border-[#111312] text-[#111312]"
                : "border-transparent text-[#68707D] hover:text-[#111312]"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Offer Letter PDF
          </button>
          <button
            onClick={() => setActiveTab("email")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === "email"
                ? "border-[#111312] text-[#111312]"
                : "border-transparent text-[#68707D] hover:text-[#111312]"
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            Email Body Preview
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-[#F3F4F6] min-h-[380px]">
          {loading ? (
            <div className="h-80 flex flex-col items-center justify-center text-[#68707D] gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#111312]" />
              <span className="text-xs font-medium">Generating Offer Letter PDF &amp; Email preview...</span>
            </div>
          ) : activeTab === "pdf" ? (
            pdfUrl ? (
              <iframe
                src={pdfUrl}
                title="Offer Letter PDF Preview"
                className="w-full h-[460px] rounded-lg border border-[#E6E8EC] bg-white"
              />
            ) : (
              <div className="h-80 flex items-center justify-center text-xs text-[#68707D]">
                PDF preview unavailable.
              </div>
            )
          ) : preview ? (
            <div
              className="bg-white rounded-xl border border-[#E6E8EC] p-5 max-w-3xl mx-auto"
              dangerouslySetInnerHTML={{ __html: preview.emailHtml }}
            />
          ) : null}
        </div>

        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[#E6E8EC] bg-white">
          <div className="flex items-center gap-1.5 text-xs text-[#68707D]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Includes PDF attachment + Public Accept/Reject portal link</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={sending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSend}
              disabled={loading || sending || !preview?.recipientEmail}
              leftIcon={sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            >
              {sending ? "Sending..." : "Send Offer Letter"}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

