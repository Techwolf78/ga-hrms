import React, { useCallback, useEffect, useState } from "react";
import { Search, Download, RotateCcw, Loader2 } from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { AuditLog } from "../../types/hrms";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { exportToCsv } from "../../lib/utils";

interface AuditLogModuleCount {
  name: string;
  count: number;
}

interface PaginatedAuditLogsResponse {
  items: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: {
    total: number;
    successCount: number;
    modules: AuditLogModuleCount[];
  };
}

const EMPTY_SUMMARY = {
  total: 0,
  successCount: 0,
  modules: [] as AuditLogModuleCount[],
};

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedModule, setSelectedModule] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery, debouncedSearch]);

  const buildFilterParams = useCallback(
    (moduleValue: string, searchValue: string) => {
      const params = new URLSearchParams();
      if (moduleValue !== "ALL") params.set("module", moduleValue);
      if (searchValue) params.set("search", searchValue);
      return params;
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    const params = buildFilterParams(selectedModule, debouncedSearch);
    params.set("paginated", "1");
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));

    setIsLoading(true);
    setError(null);

    apiRequest<PaginatedAuditLogsResponse>(`/system/audit-logs?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setLogs(res.items || []);
        setTotal(res.total ?? 0);
        setTotalPages(Math.max(1, res.totalPages ?? 1));
        setSummary(res.summary || EMPTY_SUMMARY);
        if (res.page && res.page !== page) {
          setPage(res.page);
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load audit logs.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [buildFilterParams, selectedModule, debouncedSearch, page, pageSize]);

  const handleExport = async () => {
    setIsExporting(true);
    setError(null);
    try {
      const params = buildFilterParams(selectedModule, debouncedSearch);
      params.set("export", "1");
      const exportRows = await apiRequest<AuditLog[]>(`/system/audit-logs?${params.toString()}`);
      const headers = ["Timestamp", "User", "Role", "Action", "Module", "Details", "IP Address", "Status"];
      const rows = (exportRows || []).map((l) => [
        l.timestamp || "",
        l.userName || "",
        l.userRole || "",
        l.action || "",
        l.module || "",
        l.details || "",
        l.ipAddress || "",
        l.status || "",
      ]);
      exportToCsv("GA_HRMS_Security_Audit_Logs", headers, rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export audit logs.");
    } finally {
      setIsExporting(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setSelectedModule("ALL");
    setPage(1);
  };

  const safePage = Math.min(page, totalPages);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            Security & Audit Trail
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            Tamper-evident system activity log recording all HR modifications, permissions, and administrative events.
          </p>
        </div>

        <Button
          onClick={handleExport}
          disabled={isExporting || total === 0}
          variant="outline"
          size="sm"
          leftIcon={
            isExporting ? (
              <Loader2 className="w-3.5 h-3.5 text-[#111312] animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#111312]" />
            )
          }
        >
          {isExporting ? "Exporting..." : "Export Audit Trail (CSV)"}
        </Button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl border border-[#DDE3EA] bg-white shadow-[0_2px_16px_rgba(3,45,66,0.03)]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
            Total Logged Events
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#111312] font-mono tabular-nums">
              {summary.total}
            </span>
            <span className="text-xs text-[#697586]">events</span>
          </div>
        </div>

        <div className="p-5 rounded-3xl border border-[#DDE3EA] bg-white shadow-[0_2px_16px_rgba(3,45,66,0.03)]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
            Successful Operations
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#188038] font-mono tabular-nums">
              {summary.successCount}
            </span>
            <span className="text-xs text-[#697586]">verified</span>
          </div>
        </div>

        <div className="p-5 rounded-3xl border border-[#DDE3EA] bg-white shadow-[0_2px_16px_rgba(3,45,66,0.03)]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697586]">
            Audit Coverage
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#111312] font-mono tabular-nums">
              {summary.modules.length}
            </span>
            <span className="text-xs text-[#188038] font-semibold">Active Modules</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-3xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] flex items-center gap-3 flex-wrap justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[#697586] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by action, actor, role, IP, or event details..."
            className="w-full h-9 pl-9 pr-4 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-full text-[#111312] placeholder-[#697586] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={selectedModule}
            onChange={(e) => {
              setSelectedModule(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-full text-[#111312] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
          >
            <option value="ALL">All Modules ({summary.total})</option>
            {summary.modules.map((mod) => (
              <option key={mod.name} value={mod.name}>
                {mod.name} ({mod.count})
              </option>
            ))}
          </select>

          {(selectedModule !== "ALL" || searchQuery) && (
            <button
              onClick={resetFilters}
              className="h-9 px-2.5 text-xs text-gray-500 hover:text-gray-950 hover:bg-gray-100 rounded-lg flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Audit Logs Table */}
      <div className="bg-white rounded-xl border border-gray-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Module</th>
                <th className="py-3 px-4">Event Details</th>
                <th className="py-3 px-4">Client IP</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-gray-400 text-xs">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Loading audit logs...
                    </span>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-gray-400 text-xs">
                    No audit records matching selected search query or module filter.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="py-3 px-4 text-gray-500 whitespace-nowrap font-mono text-[11px]">
                      {new Date(log.timestamp).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-semibold text-gray-950 block text-xs">{log.userName}</span>
                      <span className="text-[10px] text-gray-500 font-mono">{log.userRole}</span>
                    </td>

                    <td className="py-3 px-4 font-semibold text-gray-950">
                      {log.action}
                    </td>

                    <td className="py-3 px-4">
                      <Badge variant="neutral" size="sm">
                        {log.module}
                      </Badge>
                    </td>

                    <td className="py-3 px-4 text-gray-600 max-w-sm leading-relaxed text-xs">
                      {log.details}
                    </td>

                    <td className="py-3 px-4 font-mono text-gray-400 text-[11px]">
                      {log.ipAddress}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <Badge
                        variant={log.status === "SUCCESS" ? "success" : "warning"}
                        size="sm"
                        dot
                      >
                        {log.status}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {total > 0 && (
          <div className="px-4 py-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500">
            <span className="tabular-nums">
              Showing {(safePage - 1) * pageSize + 1} to{" "}
              {Math.min(safePage * pageSize, total)} of {total} logs
            </span>
            <div className="flex items-center gap-2">
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 px-2 text-xs bg-white border border-gray-200 rounded-lg text-gray-700"
              >
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
                <option value={200}>200 / page</option>
              </select>
              <button
                type="button"
                disabled={safePage <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                Prev
              </button>
              <span className="tabular-nums font-medium text-gray-700">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages || isLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
