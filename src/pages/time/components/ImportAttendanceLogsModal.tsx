import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Pause,
  Play,
  RotateCcw,
  Loader2,
} from "lucide-react";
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

interface InvalidRowSample {
  line: number;
  reason: string;
}

interface ParseResult {
  rows: ParsedLogRow[];
  invalidRows: InvalidRowSample[];
  headerError: string | null;
}

interface ImportProgress {
  status: "idle" | "running" | "cooling" | "retrying" | "paused" | "error" | "completed";
  currentBatch: number;
  totalBatches: number;
  processedPunches: number;
  totalPunches: number;
  importedRecords: number;
  retryAttempt: number;
  maxRetries: number;
  statusMessage: string;
}

const BATCH_MAX_GROUPS = 20;
const BATCH_MAX_PUNCHES = 100;
const BATCH_DELAY_MS = 450;
const MAX_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 1200;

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

const INITIAL_PROGRESS: ImportProgress = {
  status: "idle",
  currentBatch: 0,
  totalBatches: 0,
  processedPunches: 0,
  totalPunches: 0,
  importedRecords: 0,
  retryAttempt: 0,
  maxRetries: MAX_RETRIES,
  statusMessage: "",
};

function cleanCell(raw: string | undefined): string {
  return (raw || "").trim().replace(/^"(.*)"$/, "$1").trim();
}

function parseLogDateTime(raw: string): { date: string; time: string } | null {
  const s = cleanCell(raw);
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

  // Format: "07/12/2026 17:27:35" or "07-12-2026 17:27:35" (DD/MM/YYYY)
  const m3 = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})/);
  if (m3) {
    return {
      date: `${m3[3]}-${m3[2].padStart(2, "0")}-${m3[1].padStart(2, "0")}`,
      time: `${m3[4].padStart(2, "0")}:${m3[5].padStart(2, "0")}`,
    };
  }

  return null;
}

function parseDeviceLogsText(text: string): ParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return { rows: [], invalidRows: [], headerError: "The selected file is empty." };
  }
  if (lines.length < 2) {
    return {
      rows: [],
      invalidRows: [],
      headerError: "The file only contains a header row and no attendance log rows.",
    };
  }

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const headers = lines[0].split(delimiter).map((h) => cleanCell(h).toLowerCase());

  const idxUser = headers.findIndex(
    (h) => h === "userid" || h === "user id" || h === "employee code" || h === "empcode"
  );
  const idxDate = headers.findIndex(
    (h) => h === "log date" || h === "logdate" || h === "timestamp" || h === "date"
  );
  const idxState = headers.findIndex((h) => h === "att state" || h === "state" || h === "type");
  const idxDevice = headers.findIndex((h) => h === "device name" || h === "device");

  const missingCols: string[] = [];
  if (idxUser === -1) missingCols.push("UserId");
  if (idxDate === -1) missingCols.push("Log Date");
  if (missingCols.length > 0) {
    return {
      rows: [],
      invalidRows: [],
      headerError: `Missing required column(s): ${missingCols.join(", ")}. Expected columns: UserId, Log Date, Att State, Device Name.`,
    };
  }

  const rows: ParsedLogRow[] = [];
  const invalidRows: InvalidRowSample[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delimiter);
    const employeeCode = cleanCell(cols[idxUser]);
    const rawDate = cleanCell(cols[idxDate]);
    const parsed = parseLogDateTime(rawDate);

    if (!employeeCode) {
      invalidRows.push({ line: i + 1, reason: "Missing UserId" });
      continue;
    }
    if (!parsed) {
      invalidRows.push({ line: i + 1, reason: `Invalid Log Date ("${rawDate || "empty"}")` });
      continue;
    }

    rows.push({
      employeeCode,
      date: parsed.date,
      time: parsed.time,
      attState: idxState >= 0 ? cleanCell(cols[idxState]) : undefined,
      deviceName: idxDevice >= 0 ? cleanCell(cols[idxDevice]) : undefined,
    });
  }

  return { rows, invalidRows, headerError: null };
}

/**
 * Group rows by (employeeCode, date) sorted chronologically so a single employee-day
 * is never split across batches (the backend replaces punches per employee-day).
 */
function buildImportBatches(rows: ParsedLogRow[]): ParsedLogRow[][] {
  const groupsMap = new Map<string, { date: string; rows: ParsedLogRow[] }>();
  for (const row of rows) {
    const key = `${row.employeeCode.trim().toUpperCase()}__${row.date}`;
    const existing = groupsMap.get(key);
    if (existing) {
      existing.rows.push(row);
    } else {
      groupsMap.set(key, { date: row.date, rows: [row] });
    }
  }

  const sortedGroups = Array.from(groupsMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const batches: ParsedLogRow[][] = [];
  let currentBatch: ParsedLogRow[] = [];
  let currentGroupCount = 0;

  for (const group of sortedGroups) {
    const wouldExceedGroups = currentGroupCount >= BATCH_MAX_GROUPS;
    const wouldExceedPunches =
      currentBatch.length > 0 && currentBatch.length + group.rows.length > BATCH_MAX_PUNCHES;

    if (wouldExceedGroups || wouldExceedPunches) {
      batches.push(currentBatch);
      currentBatch = [];
      currentGroupCount = 0;
    }

    currentBatch.push(...group.rows);
    currentGroupCount += 1;
  }

  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  return batches;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isNonRetryableError(err: unknown): boolean {
  if (err && typeof err === "object" && "status" in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === "number") {
      return status >= 400 && status < 500 && status !== 408 && status !== 429;
    }
  }
  return false;
}

export function ImportAttendanceLogsModal({
  isOpen,
  onClose,
  onImported,
}: ImportAttendanceLogsModalProps) {
  const { employees } = useHrms();
  const [fileName, setFileName] = useState<string>("");
  const [parsedRows, setParsedRows] = useState<ParsedLogRow[]>([]);
  const [invalidRows, setInvalidRows] = useState<InvalidRowSample[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<ImportProgress>(INITIAL_PROGRESS);
  const [result, setResult] = useState<{
    importedRecords: number;
    totalPunches: number;
    unmatchedCodes: string[];
  } | null>(null);

  const batchesRef = useRef<ParsedLogRow[][]>([]);
  const nextBatchIdxRef = useRef<number>(0);
  const accumulatedRef = useRef<{
    importedRecords: number;
    totalPunches: number;
    unmatchedCodes: Set<string>;
  }>({
    importedRecords: 0,
    totalPunches: 0,
    unmatchedCodes: new Set<string>(),
  });
  const isPausedRef = useRef<boolean>(false);
  const isCancelledRef = useRef<boolean>(false);
  const isUnmountedRef = useRef<boolean>(false);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      isCancelledRef.current = true;
    };
  }, []);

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

  const isImporting =
    progress.status === "running" ||
    progress.status === "cooling" ||
    progress.status === "retrying";

  const resetImportState = () => {
    batchesRef.current = [];
    nextBatchIdxRef.current = 0;
    accumulatedRef.current = {
      importedRecords: 0,
      totalPunches: 0,
      unmatchedCodes: new Set<string>(),
    };
    isPausedRef.current = false;
    isCancelledRef.current = false;
    setProgress(INITIAL_PROGRESS);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const hasValidExt = [".xls", ".tsv", ".csv", ".txt"].some((ext) => lowerName.endsWith(ext));

    setError(null);
    setResult(null);
    resetImportState();
    setFileName(file.name);

    if (!hasValidExt) {
      setParsedRows([]);
      setInvalidRows([]);
      setError("Unsupported file type. Please select a .xls, .tsv, .csv, or .txt export.");
      return;
    }

    try {
      const text = await file.text();
      const { rows, invalidRows: badRows, headerError } = parseDeviceLogsText(text);
      setInvalidRows(badRows);
      setParsedRows(rows);

      if (headerError) {
        setError(headerError);
      } else if (rows.length === 0) {
        setError("No valid attendance rows found after validation. Check UserId and Log Date values.");
      }
    } catch {
      setParsedRows([]);
      setInvalidRows([]);
      setError("Could not read the selected file. Please try again.");
    }
  };

  const processBatchesFrom = async (startIdx: number) => {
    const batches = batchesRef.current;
    const totalPunchesAll = batches.reduce((sum, b) => sum + b.length, 0);

    for (let i = startIdx; i < batches.length; i++) {
      if (isCancelledRef.current || isUnmountedRef.current) return;

      if (isPausedRef.current) {
        nextBatchIdxRef.current = i;
        setProgress((prev) => ({
          ...prev,
          status: "paused",
          statusMessage: `Paused at batch ${i + 1} of ${batches.length}`,
        }));
        return;
      }

      const batch = batches[i];
      let attempt = 0;
      let batchSucceeded = false;
      let lastErrorMessage = "Failed to import attendance logs";

      while (attempt < MAX_RETRIES && !batchSucceeded) {
        if (isCancelledRef.current || isUnmountedRef.current) return;

        attempt += 1;
        setProgress((prev) => ({
          ...prev,
          status: attempt > 1 ? "retrying" : "running",
          currentBatch: i + 1,
          totalBatches: batches.length,
          totalPunches: totalPunchesAll,
          retryAttempt: attempt,
          statusMessage:
            attempt > 1
              ? `Retrying batch ${i + 1}/${batches.length} (attempt ${attempt}/${MAX_RETRIES})...`
              : `Importing batch ${i + 1} of ${batches.length} (${batch.length} punches)...`,
        }));

        try {
          const res = await apiRequest<{
            importedRecords: number;
            totalPunches: number;
            unmatchedCodes: string[];
          }>("/attendance/import-logs", {
            method: "POST",
            body: JSON.stringify({ logs: batch }),
          });

          accumulatedRef.current.importedRecords += res.importedRecords || 0;
          accumulatedRef.current.totalPunches += batch.length;
          for (const code of res.unmatchedCodes || []) {
            accumulatedRef.current.unmatchedCodes.add(code);
          }
          batchSucceeded = true;
        } catch (err: unknown) {
          lastErrorMessage =
            err instanceof Error ? err.message : "Network or server error while importing batch";

          if (isNonRetryableError(err) || attempt >= MAX_RETRIES) {
            break;
          }

          const backoffMs = RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1);
          setProgress((prev) => ({
            ...prev,
            status: "retrying",
            retryAttempt: attempt,
            statusMessage: `Batch ${i + 1} failed (${lastErrorMessage}). Retrying in ${(
              backoffMs / 1000
            ).toFixed(1)}s...`,
          }));
          await sleep(backoffMs);
        }
      }

      if (!batchSucceeded) {
        nextBatchIdxRef.current = i;
        setError(
          `Batch ${i + 1}/${batches.length} failed after ${attempt} attempt(s): ${lastErrorMessage}`
        );
        setProgress((prev) => ({
          ...prev,
          status: "error",
          statusMessage: `Stopped at batch ${i + 1}/${batches.length}. You can retry remaining batches.`,
        }));
        return;
      }

      nextBatchIdxRef.current = i + 1;
      const donePunches = accumulatedRef.current.totalPunches;
      const doneRecords = accumulatedRef.current.importedRecords;

      if (i + 1 < batches.length) {
        if (isPausedRef.current) {
          setProgress((prev) => ({
            ...prev,
            status: "paused",
            currentBatch: i + 1,
            processedPunches: donePunches,
            importedRecords: doneRecords,
            retryAttempt: 0,
            statusMessage: `Paused after batch ${i + 1}/${batches.length}`,
          }));
          return;
        }

        setProgress((prev) => ({
          ...prev,
          status: "cooling",
          currentBatch: i + 1,
          processedPunches: donePunches,
          importedRecords: doneRecords,
          retryAttempt: 0,
          statusMessage: `Batch ${i + 1}/${batches.length} done. Pausing briefly before next batch...`,
        }));
        await sleep(BATCH_DELAY_MS);
      } else {
        setProgress((prev) => ({
          ...prev,
          status: "completed",
          currentBatch: batches.length,
          processedPunches: donePunches,
          importedRecords: doneRecords,
          retryAttempt: 0,
          statusMessage: "All batches imported successfully.",
        }));
      }
    }

    if (!isCancelledRef.current && !isUnmountedRef.current) {
      setResult({
        importedRecords: accumulatedRef.current.importedRecords,
        totalPunches: accumulatedRef.current.totalPunches,
        unmatchedCodes: Array.from(accumulatedRef.current.unmatchedCodes),
      });
    }
  };

  const handleStartImport = async () => {
    if (parsedRows.length === 0 || isImporting) return;

    if (summary.matchedEmployees === 0) {
      setError(
        "None of the UserId codes in this file match active employees. Please check the file before importing."
      );
      return;
    }

    setError(null);
    setResult(null);
    resetImportState();

    const batches = buildImportBatches(parsedRows);
    batchesRef.current = batches;
    nextBatchIdxRef.current = 0;

    await processBatchesFrom(0);
  };

  const handlePauseToggle = async () => {
    if (isImporting) {
      isPausedRef.current = true;
      setProgress((prev) => ({
        ...prev,
        statusMessage: "Pausing after current batch completes...",
      }));
    } else if (progress.status === "paused") {
      isPausedRef.current = false;
      setError(null);
      await processBatchesFrom(nextBatchIdxRef.current);
    }
  };

  const handleRetryRemaining = async () => {
    if (batchesRef.current.length === 0) return;
    setError(null);
    isPausedRef.current = false;
    await processBatchesFrom(nextBatchIdxRef.current);
  };

  const handleClose = () => {
    const hadImportedData = accumulatedRef.current.importedRecords > 0 && result !== null;
    isCancelledRef.current = true;
    setFileName("");
    setParsedRows([]);
    setInvalidRows([]);
    setError(null);
    setResult(null);
    resetImportState();
    onClose();
    if (hadImportedData) {
      onImported?.();
    }
  };

  const progressPct =
    progress.totalPunches > 0
      ? Math.min(100, Math.round((progress.processedPunches / progress.totalPunches) * 100))
      : 0;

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

        <label
          className={`flex flex-col items-center justify-center border-2 border-dashed border-surface-border rounded-card p-6 transition-colors ${
            isImporting || progress.status === "paused"
              ? "opacity-50 pointer-events-none bg-surface-subtle/40"
              : "cursor-pointer hover:bg-surface-hover/50"
          }`}
        >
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
            disabled={isImporting || progress.status === "paused"}
            onChange={handleFileChange}
          />
        </label>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-card bg-rose-50 border border-rose-200 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="block">{error}</span>
            </div>
          </div>
        )}

        {parsedRows.length > 0 && !result && (
          <div className="p-3 rounded-card bg-surface-subtle border border-surface-border space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-text-primary">
              <FileSpreadsheet className="w-4 h-4 text-primary" />
              <span>Validation & Preview Summary</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                Valid Punches: <span className="font-semibold">{summary.totalRows}</span>
              </div>
              <div>
                Date Range: <span className="font-semibold">{summary.dateRange}</span>
              </div>
              <div>
                Matched Employees:{" "}
                <span className="font-semibold text-emerald-600">{summary.matchedEmployees}</span>
              </div>
              <div>
                Unmatched Codes:{" "}
                <span className="font-semibold text-amber-600">{summary.unmatched.length}</span>
              </div>
              {invalidRows.length > 0 && (
                <div className="col-span-2 text-amber-700">
                  Skipped Invalid Rows:{" "}
                  <span className="font-semibold">{invalidRows.length}</span> (
                  {invalidRows
                    .slice(0, 3)
                    .map((r) => `Line ${r.line}: ${r.reason}`)
                    .join("; ")}
                  {invalidRows.length > 3 ? ` (+${invalidRows.length - 3} more)` : ""})
                </div>
              )}
            </div>
            {summary.unmatched.length > 0 && (
              <p className="text-[11px] text-amber-700">
                Unmatched (will be skipped): {summary.unmatched.slice(0, 10).join(", ")}
                {summary.unmatched.length > 10 ? ` (+${summary.unmatched.length - 10} more)` : ""}
              </p>
            )}
          </div>
        )}

        {/* Dedicated Throttle & Retry Progress Loader */}
        {progress.status !== "idle" && !result && (
          <div className="p-3 rounded-card bg-surface-subtle/70 border border-surface-border space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-medium text-text-primary">
                {isImporting && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
                <span>{progress.statusMessage}</span>
              </div>
              <span className="font-semibold tabular-nums text-text-primary">{progressPct}%</span>
            </div>

            <div className="w-full h-2 rounded-full bg-surface-border overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  progress.status === "error"
                    ? "bg-rose-500"
                    : progress.status === "paused"
                    ? "bg-amber-500"
                    : "bg-[#111312]"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
              <span>
                Batch {progress.currentBatch} / {progress.totalBatches} •{" "}
                {progress.processedPunches} / {progress.totalPunches} punches
              </span>
              <span>Imported records so far: {progress.importedRecords}</span>
            </div>
          </div>
        )}

        {result && (
          <div className="flex items-start gap-2 p-3 rounded-card bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Import Complete</p>
              <p className="mt-0.5">
                Populated {result.importedRecords} employee-day attendance records from{" "}
                {result.totalPunches} punches.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" size="sm" onClick={handleClose}>
            {result ? "Close" : isImporting || progress.status === "paused" ? "Cancel Import" : "Cancel"}
          </Button>

          {(isImporting || progress.status === "paused") && !result && (
            <Button
              variant="outline"
              size="sm"
              onClick={handlePauseToggle}
              leftIcon={
                isImporting ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />
              }
            >
              {isImporting ? "Pause" : "Resume"}
            </Button>
          )}

          {progress.status === "error" && !result && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleRetryRemaining}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Retry Remaining
            </Button>
          )}

          {progress.status === "idle" && !result && (
            <Button
              variant="primary"
              size="sm"
              disabled={parsedRows.length === 0 || summary.matchedEmployees === 0}
              onClick={handleStartImport}
            >
              {`Import ${parsedRows.length} Logs`}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
