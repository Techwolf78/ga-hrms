import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UploadCloud, FileText, X, AlertCircle, Building2, Eye, ExternalLink } from "lucide-react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { DocumentCategory, Employee, EmployeeDocument } from "../../types/hrms";
import {
  ALLOWED_DOC_EXTENSIONS,
  DOCUMENT_ACCEPT_ATTR,
  DOCUMENT_CATEGORIES,
  DOCUMENT_MAX_BYTES,
  formatBytes,
  getCategoryMeta,
  shortFileFormat,
} from "../../lib/documentCatalog";
import { apiRequest } from "../../lib/apiClient";
import { useToast } from "../../lib/toastContext";

export interface DocumentUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** If set, locks upload to this specific employee (used on Profile tab or Employee view). */
  lockedEmployee?: Pick<Employee, "id" | "firstName" | "lastName" | "employeeCode"> | null;
  /** List of selectable employees (for HR/Admin on Document Vault page). */
  employees?: Employee[];
  canUploadGlobal?: boolean;
  defaultCategory?: DocumentCategory;
  defaultDocumentType?: string;
  defaultTitle?: string;
  defaultGlobal?: boolean;
  onUploaded: (doc: EmployeeDocument) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsDataURL(file);
  });
}

export function DocumentUploadModal({
  isOpen,
  onClose,
  lockedEmployee = null,
  employees = [],
  canUploadGlobal = false,
  defaultCategory = "IDENTITY",
  defaultDocumentType,
  defaultTitle = "",
  defaultGlobal = false,
  onUploaded,
}: DocumentUploadModalProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isGlobal, setIsGlobal] = useState(defaultGlobal);
  const [targetEmployeeId, setTargetEmployeeId] = useState(
    lockedEmployee?.id || employees[0]?.id || ""
  );
  const [category, setCategory] = useState<DocumentCategory>(
    defaultGlobal ? "COMPANY_POLICY" : defaultCategory
  );
  const [documentType, setDocumentType] = useState(defaultDocumentType || "");
  const [title, setTitle] = useState(defaultTitle);
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !selectedFile) {
      setPreviewUrl(null);
      setIsPreviewOpen(false);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [isOpen, selectedFile]);

  const isPreviewImage = useMemo(() => {
    if (!selectedFile) return false;
    return (
      selectedFile.type.toLowerCase().startsWith("image/") ||
      /\.(png|jpe?g|webp|gif)$/i.test(selectedFile.name)
    );
  }, [selectedFile]);

  const isPreviewPdf = useMemo(() => {
    if (!selectedFile) return false;
    return (
      selectedFile.type.toLowerCase().includes("pdf") ||
      /\.pdf$/i.test(selectedFile.name)
    );
  }, [selectedFile]);

  useEffect(() => {
    if (!isOpen) return;
    setIsGlobal(defaultGlobal && canUploadGlobal && !lockedEmployee);
    setTargetEmployeeId(lockedEmployee?.id || employees[0]?.id || "");
    const nextCat: DocumentCategory =
      defaultGlobal && canUploadGlobal && !lockedEmployee
        ? "COMPANY_POLICY"
        : defaultCategory;
    setCategory(nextCat);
    const meta = getCategoryMeta(nextCat);
    setDocumentType(defaultDocumentType || meta.subtypes[0]?.code || "");
    setTitle(defaultTitle);
    setExpiryDate("");
    setNotes("");
    setSelectedFile(null);
    setIsPreviewOpen(false);
    setFileError(null);
    setSubmitting(false);
  }, [
    isOpen,
    defaultGlobal,
    canUploadGlobal,
    lockedEmployee,
    employees,
    defaultCategory,
    defaultDocumentType,
    defaultTitle,
  ]);

  const categoryMeta = useMemo(() => getCategoryMeta(category), [category]);
  const selectedSubtype = useMemo(
    () => categoryMeta.subtypes.find((s) => s.code === documentType),
    [categoryMeta, documentType]
  );

  const availableCategories = useMemo(
    () =>
      isGlobal
        ? DOCUMENT_CATEGORIES.filter((c) => c.id === "COMPANY_POLICY")
        : DOCUMENT_CATEGORIES.filter((c) => c.id !== "COMPANY_POLICY"),
    [isGlobal]
  );

  const validateAndSetFile = (file: File | null) => {
    setFileError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const extMatch = /(\.[a-z0-9]+)$/i.exec(file.name.trim());
    const ext = extMatch ? extMatch[1].toLowerCase() : "";
    if (!ALLOWED_DOC_EXTENSIONS.includes(ext)) {
      setSelectedFile(null);
      setFileError(
        `Unsupported file "${file.name}". Allowed: PDF, JPG, PNG, WebP, DOC, DOCX, XLS, XLSX, CSV.`
      );
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setFileError("Selected file is empty.");
      return;
    }
    if (file.size > DOCUMENT_MAX_BYTES) {
      setSelectedFile(null);
      setFileError(
        `File is ${formatBytes(file.size)}, which exceeds the 5 MB limit.`
      );
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(selectedSubtype && selectedSubtype.code !== "CUSTOM"
        ? selectedSubtype.label
        : file.name.replace(/\.[^.]+$/, ""));
    }
  };

  const handleCategoryChange = (nextCat: DocumentCategory) => {
    setCategory(nextCat);
    const meta = getCategoryMeta(nextCat);
    const first = meta.subtypes[0];
    setDocumentType(first?.code || "");
    if (!first?.hasExpiry) setExpiryDate("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setFileError("Please choose a file to upload.");
      return;
    }
    if (!title.trim()) {
      toast.error("Please enter a document title.");
      return;
    }
    if (!isGlobal && !lockedEmployee && !targetEmployeeId) {
      toast.error("Please select an employee.");
      return;
    }

    setSubmitting(true);
    try {
      const dataUrl = await readFileAsDataUrl(selectedFile);
      const endpoint = isGlobal
        ? "/employees/documents/global/upload"
        : `/employees/${lockedEmployee?.id || targetEmployeeId}/documents/upload`;

      const saved = await apiRequest<EmployeeDocument>(endpoint, {
        method: "POST",
        timeoutMs: 60000,
        body: JSON.stringify({
          title: title.trim(),
          category: isGlobal ? "COMPANY_POLICY" : category,
          documentType: documentType || undefined,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || "application/octet-stream",
          dataUrl,
          expiryDate: expiryDate || undefined,
          notes: notes.trim() || undefined,
        }),
      });

      toast.success(
        isGlobal
          ? `Company policy "${saved.title}" published to all employees.`
          : `"${saved.title}" (${saved.fileSize}) uploaded to vault.`
      );
      onUploaded(saved);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload document.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (isPreviewOpen) {
          setIsPreviewOpen(false);
          return;
        }
        if (!submitting) onClose();
      }}
      title={isGlobal ? "Publish Company Policy / Circular" : "Upload Corporate Document"}
      description={
        isGlobal
          ? "Upload an official PDF or document visible to every employee in the organization."
          : "Upload a real PDF, image, or Office document (max 5 MB). Stored with a server-computed SHA-256 checksum."
      }
      size="lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Upload target toggle for HR/Admin */}
        {!lockedEmployee && canUploadGlobal && (
          <div className="inline-flex p-1 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] w-full">
            <button
              type="button"
              onClick={() => {
                setIsGlobal(false);
                if (category === "COMPANY_POLICY") handleCategoryChange("IDENTITY");
              }}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                !isGlobal
                  ? "bg-white text-[#111312] shadow-xs border border-[#DDE3EA]"
                  : "text-[#697586] hover:text-[#1B2430]"
              }`}
            >
              Employee Document
            </button>
            <button
              type="button"
              onClick={() => {
                setIsGlobal(true);
                handleCategoryChange("COMPANY_POLICY");
              }}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                isGlobal
                  ? "bg-white text-[#111312] shadow-xs border border-[#DDE3EA]"
                  : "text-[#697586] hover:text-[#1B2430]"
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Company-Wide Policy (All Staff)</span>
            </button>
          </div>
        )}

        {/* Employee selector / indicator */}
        {!isGlobal &&
          (lockedEmployee ? (
            <div className="p-3 bg-[#F7F9FB] rounded-xl border border-[#DDE3EA] text-xs">
              <span className="text-[#697586]">Uploading for: </span>
              <span className="font-bold text-[#1B2430]">
                {lockedEmployee.firstName} {lockedEmployee.lastName} ({lockedEmployee.employeeCode})
              </span>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#1B2430]">
                Employee *
              </label>
              <select
                value={targetEmployeeId}
                onChange={(e) => setTargetEmployeeId(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-lg border border-[#DDE3EA] bg-white text-xs text-[#1B2430] focus:outline-none focus:border-[#111312]"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.firstName} {e.lastName} ({e.employeeCode})
                  </option>
                ))}
              </select>
            </div>
          ))}

        {/* Category + Document Subtype */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1B2430]">
              Document Category *
            </label>
            <select
              value={category}
              disabled={isGlobal}
              onChange={(e) => handleCategoryChange(e.target.value as DocumentCategory)}
              className="w-full h-9 px-3 rounded-lg border border-[#DDE3EA] bg-white text-xs text-[#1B2430] focus:outline-none focus:border-[#111312] disabled:bg-[#F7F9FB]"
            >
              {availableCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1B2430]">
              Document Type *
            </label>
            <select
              value={documentType}
              onChange={(e) => {
                const code = e.target.value;
                setDocumentType(code);
                const sub = categoryMeta.subtypes.find((s) => s.code === code);
                if (sub && sub.code !== "CUSTOM" && !title.trim()) {
                  setTitle(sub.label);
                }
              }}
              className="w-full h-9 px-3 rounded-lg border border-[#DDE3EA] bg-white text-xs text-[#1B2430] focus:outline-none focus:border-[#111312]"
            >
              {categoryMeta.subtypes.map((sub) => (
                <option key={sub.code} value={sub.code}>
                  {sub.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Title */}
        <Input
          label="Document Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Masked Aadhaar Card / FY 2025-26 Form 16"
          required
        />

        {/* Real Drag & Drop File Picker */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#1B2430]">
            Select File (PDF, Image, Word, Excel — max 5 MB) *
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept={DOCUMENT_ACCEPT_ATTR}
            onChange={(e) => {
              validateAndSetFile(e.target.files?.[0] || null);
              e.target.value = "";
            }}
            className="hidden"
          />

          {selectedFile ? (
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1B2430] truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-[#4B5D6B]">
                    {shortFileFormat(selectedFile.type || selectedFile.name)} &bull;{" "}
                    {formatBytes(selectedFile.size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPreviewOpen(true)}
                  leftIcon={<Eye className="w-3.5 h-3.5" />}
                  className="h-7 text-[11px] px-2.5"
                >
                  Preview
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-7 text-[11px] px-2.5"
                >
                  Replace
                </Button>
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="p-1.5 rounded-lg text-[#697586] hover:text-rose-600 hover:bg-rose-50"
                  aria-label="Remove file"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                validateAndSetFile(e.dataTransfer.files?.[0] || null);
              }}
              className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                isDragging
                  ? "border-[#1F8476] bg-[#E9F5F3]/50"
                  : "border-[#CBD5E1] bg-[#F7F9FB] hover:border-[#111312] hover:bg-white"
              }`}
            >
              <UploadCloud className="w-7 h-7 text-[#4B5D6B] mx-auto mb-2" />
              <p className="text-xs font-semibold text-[#1B2430]">
                Click to choose a file or drag and drop here
              </p>
              <p className="text-[11px] text-[#697586] mt-0.5">
                PDF, JPG, PNG, WebP, DOC, DOCX, XLS, XLSX, CSV &bull; Up to 5 MB
              </p>
            </div>
          )}

          {fileError && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#C62828] mt-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{fileError}</span>
            </div>
          )}
        </div>

        {/* Expiry Date + Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label={selectedSubtype?.hasExpiry ? "Expiry Date (Recommended)" : "Expiry Date (Optional)"}
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
          />
          <Input
            label="Notes / Reference (Optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Masked copy, issued 2026"
          />
        </div>

        <div className="pt-2 flex justify-end gap-2.5 border-t border-[#EDF1F6]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={submitting}
            disabled={!selectedFile || !title.trim() || submitting}
            className="bg-[#A3E635] hover:bg-[#BEF264] text-[#111312] font-bold"
          >
            {isGlobal ? "Publish Policy" : "Upload to Vault"}
          </Button>
        </div>
      </form>
    </Modal>

    {isPreviewOpen &&
      selectedFile &&
      previewUrl &&
      createPortal(
        <div
          className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setIsPreviewOpen(false);
          }}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[86vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#DDE3EA] flex items-center justify-between gap-3 bg-[#F7F9FB]">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#111312] truncate">
                  {selectedFile.name}
                </h3>
                <p className="text-[11px] text-[#697586]">
                  Local preview before upload &bull;{" "}
                  {shortFileFormat(selectedFile.type || selectedFile.name)} &bull;{" "}
                  {formatBytes(selectedFile.size)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111312] text-white text-xs font-semibold hover:bg-black"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open</span>
                </a>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="p-1.5 rounded-lg text-[#4B5D6B] hover:bg-[#E7EDF3] hover:text-[#111312]"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-[#EEF2F6] overflow-auto flex items-center justify-center p-4">
              {isPreviewImage ? (
                <img
                  src={previewUrl}
                  alt={selectedFile.name}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-md bg-white"
                />
              ) : isPreviewPdf ? (
                <iframe
                  src={previewUrl}
                  title={selectedFile.name}
                  className="w-full h-full rounded-lg border border-[#DDE3EA] bg-white"
                />
              ) : (
                <div className="bg-white rounded-xl border border-[#DDE3EA] p-8 text-center max-w-sm shadow-xs">
                  <FileText className="w-10 h-10 text-[#4B5D6B] mx-auto mb-3" />
                  <p className="text-sm font-bold text-[#111312] break-words">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-[#697586] mt-1">
                    Browser inline preview isn&apos;t available for{" "}
                    {shortFileFormat(selectedFile.type || selectedFile.name)} files.
                    Click <strong>Open</strong> above to inspect it before uploading.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

