import React, { useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  XCircle,
  Download,
  Trash2,
  FileText,
  AlertTriangle,
  Copy,
  Check,
  X,
  Clock,
} from "lucide-react";
import { EmployeeDocument } from "../../types/hrms";
import {
  getCategoryMeta,
  getDownloadUrl,
  getExpiryState,
  getSubtypeLabel,
  hasRealFile,
  shortFileFormat,
} from "../../lib/documentCatalog";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { formatDate } from "../../lib/utils";
import { useToast } from "../../lib/toastContext";

export interface DocumentPreviewModalProps {
  doc: EmployeeDocument | null;
  ownerLabel?: string;
  canVerify?: boolean;
  canDelete?: boolean;
  onClose: () => void;
  onVerify?: (doc: EmployeeDocument, status: "VERIFIED" | "REJECTED", reason?: string) => Promise<void>;
  onDelete?: (doc: EmployeeDocument) => void;
}

export function DocumentPreviewModal({
  doc,
  ownerLabel,
  canVerify = false,
  canDelete = false,
  onClose,
  onVerify,
  onDelete,
}: DocumentPreviewModalProps) {
  const toast = useToast();
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [working, setWorking] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  if (!doc) return null;

  const hasFile = hasRealFile(doc);
  const catMeta = getCategoryMeta(doc.category);
  const subtypeLabel = getSubtypeLabel(doc.category, doc.documentType);
  const expiryState = getExpiryState(doc.expiryDate);
  const isImage = (doc.fileType || "").toLowerCase().startsWith("image/");
  const isPdf = (doc.fileType || "").toLowerCase().includes("pdf") || (doc.originalFileName || "").toLowerCase().endsWith(".pdf");
  const status = doc.status || "PENDING";

  const handleCopyHash = async () => {
    if (!doc.checksumSha256) return;
    await navigator.clipboard?.writeText(doc.checksumSha256).catch(() => undefined);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1800);
  };

  const handleDecision = async (decision: "VERIFIED" | "REJECTED") => {
    if (!onVerify) return;
    if (decision === "REJECTED" && !rejectMode) {
      setRejectMode(true);
      return;
    }
    if (decision === "REJECTED" && rejectionReason.trim().length < 3) {
      toast.error("Please enter a short rejection reason.");
      return;
    }
    setWorking(true);
    try {
      await onVerify(doc, decision, decision === "REJECTED" ? rejectionReason.trim() : undefined);
      setRejectMode(false);
      setRejectionReason("");
    } finally {
      setWorking(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-5 py-3.5 border-b border-[#DDE3EA] flex items-center justify-between gap-3 bg-[#F7F9FB]">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#111312] truncate">{doc.title}</h3>
            <p className="text-[11px] text-[#697586] truncate">
              {catMeta.label}
              {subtypeLabel && subtypeLabel !== doc.title ? ` · ${subtypeLabel}` : ""}
              {ownerLabel ? ` · ${ownerLabel}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasFile && (
              <a
                href={getDownloadUrl(doc.r2Key!)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111312] text-white text-xs font-semibold hover:bg-black"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1.5 rounded-lg text-[#4B5D6B] hover:bg-gray-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Preview left, Metadata & actions right */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-auto">
          <div className="lg:col-span-8 bg-[#EDF1F6]/70 p-4 flex items-center justify-center min-h-[360px]">
            {!hasFile ? (
              <div className="max-w-sm text-center p-6 bg-white rounded-2xl border border-amber-200 space-y-2">
                <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
                <p className="text-sm font-bold text-[#1B2430]">No File Attached</p>
                <p className="text-xs text-[#697586]">
                  This is a legacy metadata-only record with no uploaded file. Please delete it or upload the real document.
                </p>
              </div>
            ) : isImage ? (
              <img
                src={doc.r2Key!}
                alt={doc.title}
                className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-sm bg-white"
              />
            ) : isPdf ? (
              <iframe
                src={doc.r2Key!}
                title={doc.title}
                className="w-full h-[70vh] rounded-lg border border-[#DDE3EA] bg-white"
              />
            ) : (
              <div className="max-w-sm text-center p-6 bg-white rounded-2xl border border-[#DDE3EA] space-y-3">
                <FileText className="w-10 h-10 text-[#111312] mx-auto" />
                <div>
                  <p className="text-sm font-bold text-[#1B2430]">
                    {doc.originalFileName || doc.title}
                  </p>
                  <p className="text-xs text-[#697586] mt-0.5">
                    {shortFileFormat(doc.fileType || doc.originalFileName)} &bull; {doc.fileSize}
                  </p>
                </div>
                <p className="text-[11px] text-[#697586]">
                  Inline preview isn&apos;t available for this Office/spreadsheet format.
                </p>
                <a
                  href={getDownloadUrl(doc.r2Key!)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111312] text-white text-xs font-semibold hover:bg-black"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download File</span>
                </a>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#DDE3EA] p-4 space-y-4 bg-white">
            {/* Verification Status */}
            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#697586]">
                Verification Status
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                {!hasFile ? (
                  <Badge variant="warning" size="sm" dot>
                    No File Attached
                  </Badge>
                ) : status === "VERIFIED" ? (
                  <Badge variant="success" size="sm" dot>
                    Verified
                  </Badge>
                ) : status === "REJECTED" ? (
                  <Badge variant="danger" size="sm" dot>
                    Rejected
                  </Badge>
                ) : (
                  <Badge variant="warning" size="sm" dot>
                    Pending Review
                  </Badge>
                )}
              </div>
              {doc.verifiedBy && (
                <p className="text-[11px] text-[#697586]">
                  By {doc.verifiedBy}
                  {doc.verifiedAt ? ` · ${formatDate(doc.verifiedAt.slice(0, 10))}` : ""}
                </p>
              )}
              {doc.rejectionReason && (
                <p className="text-[11px] text-[#C62828] bg-rose-50 border border-rose-200 rounded-lg p-2">
                  {doc.rejectionReason}
                </p>
              )}
            </div>

            {/* File Metadata */}
            <div className="space-y-2 pt-3 border-t border-[#EDF1F6] text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#697586]">File Name</span>
                <span className="font-medium text-[#1B2430] truncate max-w-[180px]" title={doc.originalFileName || doc.title}>
                  {doc.originalFileName || "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#697586]">Format / Size</span>
                <span className="font-medium text-[#1B2430]">
                  {shortFileFormat(doc.fileType || doc.originalFileName)} &bull; {doc.fileSize}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#697586]">Uploaded On</span>
                <span className="font-medium text-[#1B2430]">
                  {formatDate(doc.uploadDate)}
                </span>
              </div>
              {doc.uploadedBy && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#697586]">Uploaded By</span>
                  <span className="font-medium text-[#1B2430] truncate max-w-[180px]">
                    {doc.uploadedBy}
                  </span>
                </div>
              )}
              {doc.expiryDate && (
                <div className="flex justify-between items-center gap-2">
                  <span className="text-[#697586]">Expiry Date</span>
                  <span
                    className={`font-semibold inline-flex items-center gap-1 ${
                      expiryState === "EXPIRED"
                        ? "text-[#C62828]"
                        : expiryState === "EXPIRING_SOON"
                        ? "text-amber-700"
                        : "text-[#1B2430]"
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    {formatDate(doc.expiryDate)}
                    {expiryState === "EXPIRED"
                      ? " (Expired)"
                      : expiryState === "EXPIRING_SOON"
                      ? " (Soon)"
                      : ""}
                  </span>
                </div>
              )}
              {doc.checksumSha256 && (
                <div className="pt-1">
                  <span className="text-[#697586] block mb-1">SHA-256 Checksum</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyHash()}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F7F9FB] border border-[#DDE3EA] text-[10px] font-mono text-[#4B5D6B] hover:border-[#111312]"
                    title="Copy full SHA-256 checksum"
                  >
                    <span className="truncate">{doc.checksumSha256}</span>
                    {copiedHash ? (
                      <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 shrink-0" />
                    )}
                  </button>
                </div>
              )}
              {doc.notes && (
                <div className="pt-1">
                  <span className="text-[#697586] block mb-1">Notes</span>
                  <p className="text-[11px] text-[#1B2430] bg-[#F7F9FB] border border-[#DDE3EA] rounded-lg p-2">
                    {doc.notes}
                  </p>
                </div>
              )}
            </div>

            {/* HR Verification Actions */}
            {canVerify && hasFile && onVerify && (
              <div className="space-y-2 pt-3 border-t border-[#EDF1F6]">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[#697586]">
                  HR Verification
                </p>
                {rejectMode && (
                  <textarea
                    rows={2}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Reason for rejecting (e.g. blurry scan, expired ID)..."
                    className="w-full text-xs p-2 rounded-lg border border-[#DDE3EA] focus:outline-none focus:border-[#111312]"
                  />
                )}
                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={working}
                    onClick={() => void handleDecision("VERIFIED")}
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    className="flex-1 bg-[#A3E635] hover:bg-[#BEF264] text-[#111312] font-bold"
                  >
                    Verify
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={working}
                    onClick={() => void handleDecision("REJECTED")}
                    leftIcon={<XCircle className="w-3.5 h-3.5" />}
                    className="flex-1 border-rose-300 text-[#C62828] hover:bg-rose-50"
                  >
                    {rejectMode ? "Confirm Reject" : "Reject"}
                  </Button>
                </div>
              </div>
            )}

            {/* Delete Action */}
            {canDelete && onDelete && (
              <div className="pt-3 border-t border-[#EDF1F6]">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onDelete(doc)}
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  className="w-full border-rose-200 text-[#C62828] hover:bg-rose-50"
                >
                  Delete Document
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

