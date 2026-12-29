import React, { useEffect, useMemo, useState } from "react";
import {
  LifeBuoy,
  Plus,
  Search,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  X,
} from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { useAuth } from "../../lib/authContext";
import { useHrms } from "../../lib/hrmsContext";
import { useToast } from "../../lib/toastContext";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";

interface TicketItem {
  id: string;
  ticketNumber: string;
  employeeId: string;
  category: string;
  subCategory?: string | null;
  title: string;
  description: string;
  location?: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  assignedTo?: string | null;
  resolutionNote?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  employee?: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    department?: { name: string } | null;
    branch?: { name: string } | null;
  };
}

const TICKET_CATEGORIES: Array<{ label: string; subs: string[] }> = [
  {
    label: "Hardware & Devices",
    subs: ["Laptop Issue", "Monitor / Display", "Keyboard / Mouse", "Charger / Battery", "Headset / Webcam", "Other Hardware"],
  },
  {
    label: "IT & Software",
    subs: ["Software Installation", "Email / Outlook", "VPN / Access", "HRMS / Portal Bug", "Password / Account", "Other Software"],
  },
  {
    label: "Network & Wi-Fi",
    subs: ["Slow Internet", "Wi-Fi Disconnecting", "LAN Port Issue", "Printer / Scanner Network"],
  },
  {
    label: "Washroom & Sanitation",
    subs: ["Washroom Dirty / Cleaning Needed", "No Water in Washroom", "Flush / Tap Leakage", "Soap / Tissue Refill", "Bad Odor"],
  },
  {
    label: "Pantry & Drinking Water",
    subs: ["Drinking Water Dispenser Empty", "Water Cooler Issue", "Coffee Machine Not Working", "Tea / Coffee / Milk Refill", "Pantry Cleaning"],
  },
  {
    label: "Office Supplies & Stationery",
    subs: ["A4 Printing Paper Empty", "Printer Toner / Ink", "Pens / Notebooks / Markers", "ID Card / Lanyard"],
  },
  {
    label: "Facilities & Maintenance",
    subs: ["AC Not Cooling", "Lights / Electrical", "Chair / Desk Repair", "Door / Lock Issue", "Housekeeping"],
  },
  {
    label: "Other",
    subs: ["General Request", "Security / Access Card", "Parking"],
  },
];

export const TicketsPage: React.FC = () => {
  const { user } = useAuth();
  const { refreshNotifications } = useHrms();
  const { success, error: showError } = useToast();
  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Raise ticket modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [category, setCategory] = useState(TICKET_CATEGORIES[0].label);
  const [subCategory, setSubCategory] = useState(TICKET_CATEGORIES[0].subs[0]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH" | "URGENT">("MEDIUM");
  const [submitting, setSubmitting] = useState(false);

  // Admin update modal
  const [editing, setEditing] = useState<TicketItem | null>(null);
  const [editStatus, setEditStatus] = useState<TicketItem["status"]>("OPEN");
  const [editAssignedTo, setEditAssignedTo] = useState("");
  const [editResolution, setEditResolution] = useState("");
  const [updating, setUpdating] = useState(false);

  const loadTickets = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest<TicketItem[] | { data?: TicketItem[] }>("/tickets");
      setTickets(Array.isArray(res) ? res : res?.data || []);
    } catch (err: any) {
      if (!silent) showError(err?.message || "Failed to load tickets");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadTickets();
    const onTicketsUpdated = () => {
      void loadTickets(true);
    };
    window.addEventListener("hrms:tickets-updated", onTicketsUpdated);
    return () => {
      window.removeEventListener("hrms:tickets-updated", onTicketsUpdated);
    };
  }, []);

  const currentSubs = useMemo(
    () => TICKET_CATEGORIES.find((c) => c.label === category)?.subs ?? [],
    [category]
  );

  const handleCategoryChange = (nextCat: string) => {
    setCategory(nextCat);
    const subs = TICKET_CATEGORIES.find((c) => c.label === nextCat)?.subs ?? [];
    setSubCategory(subs[0] || "");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      showError("Please enter a subject and description");
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest("/tickets", {
        method: "POST",
        body: JSON.stringify({
          category,
          subCategory: subCategory || undefined,
          title: title.trim(),
          description: description.trim(),
          location: location.trim() || undefined,
          priority,
        }),
      });
      success("Helpdesk ticket raised successfully");
      setIsCreateOpen(false);
      setTitle("");
      setDescription("");
      setLocation("");
      setPriority("MEDIUM");
      await loadTickets();
      void refreshNotifications();
    } catch (err: any) {
      showError(err?.message || "Failed to raise ticket");
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (t: TicketItem) => {
    setEditing(t);
    setEditStatus(t.status);
    setEditAssignedTo(t.assignedTo || "");
    setEditResolution(t.resolutionNote || "");
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setUpdating(true);
    try {
      await apiRequest(`/tickets/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: editStatus,
          assignedTo: editAssignedTo.trim() || null,
          resolutionNote: editResolution.trim() || null,
        }),
      });
      success(`Ticket ${editing.ticketNumber} updated`);
      setEditing(null);
      await loadTickets();
      void refreshNotifications();
    } catch (err: any) {
      showError(err?.message || "Failed to update ticket");
    } finally {
      setUpdating(false);
    }
  };

  const filtered = useMemo(() => {
    return tickets.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && t.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const empName = `${t.employee?.firstName || ""} ${t.employee?.lastName || ""} ${t.employee?.employeeCode || ""}`.toLowerCase();
        return (
          t.ticketNumber.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          (t.subCategory || "").toLowerCase().includes(q) ||
          empName.includes(q)
        );
      }
      return true;
    });
  }, [tickets, statusFilter, categoryFilter, search]);

  const counts = useMemo(() => {
    return {
      open: tickets.filter((t) => t.status === "OPEN").length,
      inProgress: tickets.filter((t) => t.status === "IN_PROGRESS").length,
      resolved: tickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length,
      urgent: tickets.filter((t) => t.priority === "URGENT" && t.status !== "RESOLVED" && t.status !== "CLOSED").length,
    };
  }, [tickets]);

  const statusBadge = (status: TicketItem["status"]) => {
    if (status === "OPEN") return <Badge variant="warning">Open</Badge>;
    if (status === "IN_PROGRESS") return <Badge variant="cyan">In Progress</Badge>;
    if (status === "RESOLVED") return <Badge variant="success">Resolved</Badge>;
    return <Badge variant="neutral">Closed</Badge>;
  };

  const priorityBadge = (p: TicketItem["priority"]) => {
    if (p === "URGENT") return <Badge variant="danger">Urgent</Badge>;
    if (p === "HIGH") return <Badge variant="warning">High</Badge>;
    if (p === "MEDIUM") return <Badge variant="cyan">Medium</Badge>;
    return <Badge variant="neutral">Low</Badge>;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111312] flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-[#032D42]" />
            Helpdesk &amp; Support Tickets
          </h1>
          <p className="text-xs text-[#697586] mt-0.5">
            Raise and track IT, Hardware, Washroom, Pantry, Water, Coffee Machine, Stationery &amp; Office Facility issues.
          </p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)} className="inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" />
          Raise Ticket
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-[#DDE3EA] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-[#697586] uppercase">Open</p>
            <p className="text-2xl font-bold text-[#111312] mt-1">{counts.open}</p>
          </div>
          <Clock className="w-5 h-5 text-amber-500" />
        </div>
        <div className="bg-white rounded-2xl border border-[#DDE3EA] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-[#697586] uppercase">In Progress</p>
            <p className="text-2xl font-bold text-[#111312] mt-1">{counts.inProgress}</p>
          </div>
          <Wrench className="w-5 h-5 text-sky-500" />
        </div>
        <div className="bg-white rounded-2xl border border-[#DDE3EA] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-[#697586] uppercase">Resolved</p>
            <p className="text-2xl font-bold text-[#111312] mt-1">{counts.resolved}</p>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
        </div>
        <div className="bg-white rounded-2xl border border-[#DDE3EA] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-[#697586] uppercase">Urgent Active</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{counts.urgent}</p>
          </div>
          <AlertTriangle className="w-5 h-5 text-rose-500" />
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] p-3 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket #, subject, category, or employee..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DDE3EA] text-xs"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-[#DDE3EA] px-3 py-2 text-xs bg-white"
        >
          <option value="ALL">All Categories</option>
          {TICKET_CATEGORIES.map((c) => (
            <option key={c.label} value={c.label}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#DDE3EA] px-3 py-2 text-xs bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>

      {/* Tickets Table */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DDE3EA] bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-[#697586]">
                <th className="py-3 px-4">Ticket</th>
                {isAdmin && <th className="py-3 px-4">Raised By</th>}
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Issue &amp; Location</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                {isAdmin && <th className="py-3 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE3EA] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 5} className="py-8 text-center text-[#697586]">
                    Loading tickets...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 5} className="py-8 text-center text-[#697586]">
                    No tickets found.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50/60">
                    <td className="py-3 px-4 font-mono font-semibold text-[#032D42] whitespace-nowrap">
                      {t.ticketNumber}
                      <div className="text-[10px] font-sans font-normal text-[#697586]">
                        {new Date(t.createdAt).toLocaleDateString("en-IN")}
                      </div>
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#111312]">
                          {t.employee ? `${t.employee.firstName} ${t.employee.lastName}` : "Employee"}
                        </div>
                        <div className="text-[10px] text-[#697586]">
                          {t.employee?.employeeCode} {t.employee?.department?.name ? `· ${t.employee.department.name}` : ""}
                        </div>
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#111312]">{t.category}</div>
                      {t.subCategory && <div className="text-[10px] text-[#697586]">{t.subCategory}</div>}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-semibold text-[#111312]">{t.title}</div>
                      <div className="text-[11px] text-[#697586] line-clamp-2">{t.description}</div>
                      {t.location && (
                        <div className="text-[10px] text-[#032D42] mt-0.5">Location: {t.location}</div>
                      )}
                      {t.resolutionNote && (
                        <div className="text-[10px] text-emerald-700 mt-0.5">Resolution: {t.resolutionNote}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">{priorityBadge(t.priority)}</td>
                    <td className="py-3 px-4">
                      {statusBadge(t.status)}
                      {t.assignedTo && (
                        <div className="text-[10px] text-[#697586] mt-0.5">Assigned: {t.assignedTo}</div>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="px-2.5 py-1 rounded-lg border border-[#DDE3EA] bg-white hover:bg-gray-50 text-[11px] font-semibold text-[#111312]"
                        >
                          Manage
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Raise Ticket Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#DDE3EA] w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111312]">Raise Helpdesk Ticket</h2>
              <button type="button" onClick={() => setIsCreateOpen(false)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#111312] mb-1">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 bg-white"
                  >
                    {TICKET_CATEGORIES.map((c) => (
                      <option key={c.label} value={c.label}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#111312] mb-1">Issue Type</label>
                  <select
                    value={subCategory}
                    onChange={(e) => setSubCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 bg-white"
                  >
                    {currentSubs.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#111312] mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. No drinking water in 9th floor pantry / Laptop charger not working"
                  className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#111312] mb-1">Location / Floor / Desk</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. 9th Floor Pantry / IT Bay"
                    className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#111312] mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as any)}
                    className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#111312] mb-1">Description *</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the issue in detail..."
                  className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Submitting..." : "Submit Ticket"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Manage Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#DDE3EA] w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111312]">Manage {editing.ticketNumber}</h2>
              <button type="button" onClick={() => setEditing(null)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#111312] mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as any)}
                  className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2 bg-white"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#111312] mb-1">Assigned To</label>
                <input
                  type="text"
                  value={editAssignedTo}
                  onChange={(e) => setEditAssignedTo(e.target.value)}
                  placeholder="e.g. IT Team / Admin / Housekeeping"
                  className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#111312] mb-1">Resolution Note</label>
                <textarea
                  rows={3}
                  value={editResolution}
                  onChange={(e) => setEditResolution(e.target.value)}
                  placeholder="Action taken or remarks..."
                  className="w-full rounded-xl border border-[#DDE3EA] px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={updating}>
                  {updating ? "Saving..." : "Update Ticket"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
