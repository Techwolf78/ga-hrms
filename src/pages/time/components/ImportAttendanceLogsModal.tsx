import React, { useState, useMemo } from "react";
import { Upload, FileSpreadsheet, CheckCircle2, AlertCircle } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import { Button } from "../../../components/ui/Button";
import { useHrms } from "../../../lib/hrmsContext";
import { apiRequest } from "../../../lib/apiClient";

export interface ImportAttendanceLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported?: () => void;
}

interface ParsedLogRow {
  employeeCode: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  attState?: string;
  deviceName?: string;
}

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

function parseLogDateTime(raw: string): { date: string; time: string } | null {
  const s = raw.trim();
  if (!s) return null;

  // Format: "07 Dec 2026 17:27:35"
  const m1 = s.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{1,2}):(\d{2})/);
  if (m1) {
    const day = m1[1].padStart(2, "0");
    const mon = MONTHS[m1[2].toLowerCase()];
    const year = m1[3];
    const hh = m1[4].padStart(2, "0");
    const mm = m1[5].padStart(2, "0");
    if (mon) return { date: `${year}-${mon}-${day}`, time: `${hh}:${mm}` };
  }

  // Format: "2026-12-07 17:27:35" or "2026-12-07T17:27:35"
  const m2 = s.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{1,2}):(\d{2})/);
  if (m2) {
    return {
      date: `${m2[1]}-${m2[2]}-${m2[3]}`,
      time: `${m2[4].padStart(2, "0")}:${m2[5].padStart(2, "0")}`,
    };
  }

  return null;
}

function parseDeviceLogsText(text: string): ParsedLogRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase());

  const idxUser = headers.findIndex((h) => h === "userid" || h === "user id" || h === "employee code" || h === "empcode");
  const idxDate = headers.findIndex((h) => h === "log date" || h === "logdate" || h === "timestamp" || h === "date");
  const idxState = headers.findIndex((h) => h === "att state" || h === "state" || h === "type");
  const idxDevice = headers.findIndex((h) => h === "device name" || h === "device");

  if (idxUser === -1 || idxDate === -1) return [];

  const rows: ParsedLogRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delimiter);
    const employeeCode = (cols[idxUser] || "").trim();
    const parsed = parseLogDateTime(cols[idxDate] || "");
    if (!employeeCode || !parsed) continue;

    rows.push({
      employeeCode,
      date: parsed.date,
      time: parsed.time,
      attState: idxState >= 0 ? (cols[idxState] || "").trim() : undefined,
      deviceName: idxDevice >= 0 ? (cols[idxDevice] || "").trim() : undefined,
    });
  }
  return rows;
}

export function ImportAttendanceLogsModal({
  isOpen,
  onClose,
  onImported,
}: ImportAttendanceLogsModalProps) {
  const { employees } = useHrms();
  const [fileName, setFileName] = useState<string>("");
  const [parsedRows, setParsedRows] = useState<ParsedLogRow[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    importedRecords: number;
    totalPunches: number;
    unmatchedCodes: string[];
  } | null>(null);

  const empCodeSet = useMemo(
    () => new Set(employees.map((e) => e.employeeCode.trim().toUpperCase())),
    [employees]
  );

  const summary = useMemo(() => {
    const uniqueCodes = new Set(parsedRows.map((r) => r.employeeCode.toUpperCase()));
    const unmatched = Array.from(uniqueCodes).filter((c) => !empCodeSet.has(c));
    const dates = Array.from(new Set(parsedRows.map((r) => r.date))).sort();
    return {
      totalRows: parsedRows.length,
      uniqueEmployees: uniqueCodes.size,
      matchedEmployees: uniqueCodes.size - unmatched.length,
      unmatched,
      dateRange: dates.length > 0 ? `${dates[0]} to ${dates[dates.length - 1]}` : "-",
    };
  }, [parsedRows, empCodeSet]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    setFileName(file.name);

    const text = await file.text();
    const rows = parseDeviceLogsText(text);
    if (rows.length === 0) {
      setError("Could not parse any valid rows. Make sure the file has 'UserId' and 'Log Date' columns.");
    }
    setParsedRows(rows);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        importedRecords: number;
        totalPunches: number;
        unmatchedCodes: string[];
      }>("/attendance/import-logs", {
        method: "POST",
        body: JSON.stringify({ logs: parsedRows }),
      });
      setResult(res);
      onImported?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to import attendance logs");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setFileName("");
    setParsedRows([]);
    setError(null);
    setResult(null);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Import Device Attendance Logs"
      size="lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-text-muted">
          Upload raw biometric/device log exports (.xls, .tsv, .csv) to populate past attendance.
        </p>
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-surface-border rounded-card p-6 cursor-pointer hover:bg-surface-hover/50 transition-colors">
          <Upload className="w-6 h-6 text-text-muted mb-2" />
          <span className="text-xs font-medium text-text-primary">
            {fileName ? fileName : "Click to select DeviceLogs (.xls / .tsv / .csv)"}
          </span>
          <span className="text-[11px] text-text-muted mt-1">
            Expects columns: UserId, Log Date, Att State, Device Name
          </span>
          <input
            type="file"
            accept=".xls,.tsv,.csv,.txt"
            className="hidden"
            onChange={handleFileChange}
          />
        </label>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-card bg-rose-50 border border-rose-200 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {parsedRows.length > 0 && !result && (
          <div className="p-3 rounded-card bg-surface-subtle border border-surface-border space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-text-primary">
              <FileSpreadsheet className="w-4 h-4 text-primary" />
              <span>Preview Summary</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>Total Punches: <span className="font-semibold">{summary.totalRows}</span></div>
              <div>Date Range: <span className="font-semibold">{summary.dateRange}</span></div>
              <div>Matched Employees: <span className="font-semibold text-emerald-600">{summary.matchedEmployees}</span></div>
              <div>Unmatched Codes: <span className="font-semibold text-amber-600">{summary.unmatched.length}</span></div>
            </div>
            {summary.unmatched.length > 0 && (
              <p className="text-[11px] text-amber-700">
                Unmatched (will be skipped): {summary.unmatched.slice(0, 10).join(", ")}
                {summary.unmatched.length > 10 ? ` (+${summary.unmatched.length - 10} more)` : ""}
              </p>
            )}
          </div>
        )}

        {result && (
          <div className="flex items-start gap-2 p-3 rounded-card bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Import Complete</p>
              <p className="mt-0.5">
                Populated {result.importedRecords} employee-day attendance records from {result.totalPunches} punches.
              </p>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={handleClose}>
            {result ? "Close" : "Cancel"}
          </Button>
          {!result && (
            <Button
              variant="primary"
              size="sm"
              disabled={parsedRows.length === 0 || isSubmitting}
              onClick={handleImport}
            >
              {isSubmitting ? "Importing..." : `Import ${parsedRows.length} Logs`}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

