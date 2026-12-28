import { useCallback, useEffect, useMemo, useState } from "react";
import { Shield, Check, X, Loader2, Search, UserCog, RefreshCw, Users, RotateCcw } from "lucide-react";
import { useAuth } from "../../lib/authContext";
import { useToast } from "../../lib/toastContext";
import { apiRequest } from "../../lib/apiClient";
import { UserRole } from "../../types/hrms";
import { Card, CardHeader, CardTitle, CardContent } from "../../components/ui/Card";
import { Tabs, TabList, TabTrigger, TabContent } from "../../components/ui/Tabs";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { formatDate } from "../../lib/utils";

interface RoleEntry {
  role: UserRole;
  permissions: string[];
}

interface ManagedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  employeeId: string | null;
  lastLoginAt: string | null;
  employee?: {
    employeeCode: string;
    avatar: string | null;
    departmentId: string;
    department?: { name: string } | null;
    designation?: { title: string } | null;
  } | null;
}

const FALLBACK_ROLES: UserRole[] = ["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"];

function formatRoleLabel(role: string): string {
  return role.replace(/_/g, " ");
}

function getRoleBadgeVariant(role: string): "success" | "warning" | "cyan" | "neutral" | "danger" {
  switch (role) {
    case "SUPER_ADMIN":
      return "danger";
    case "HR_ADMIN":
      return "warning";
    case "MANAGER":
      return "cyan";
    default:
      return "neutral";
  }
}

export function UsersRolesPage() {
  const { user, switchRole } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<"users" | "matrix">("users");
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [allPermissions, setAllPermissions] = useState<string[]>([]);
  const [matrixLoading, setMatrixLoading] = useState(true);
  const [matrixError, setMatrixError] = useState<string | null>(null);

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [draftRoles, setDraftRoles] = useState<Record<string, UserRole>>({});
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    target: ManagedUser;
    nextRole: UserRole;
  } | null>(null);

  const loadMatrix = useCallback(async () => {
    setMatrixLoading(true);
    setMatrixError(null);
    try {
      const [roleData, permData] = await Promise.all([
        apiRequest<RoleEntry[]>("/system/roles"),
        apiRequest<string[]>("/system/permissions"),
      ]);
      setRoles(Array.isArray(roleData) ? roleData : []);
      const normalizedPerms = Array.isArray(permData)
        ? permData
            .map((p: unknown) =>
              typeof p === "string"
                ? p
                : p && typeof p === "object"
                ? String((p as Record<string, unknown>).key ?? (p as Record<string, unknown>).name ?? "")
                : ""
            )
            .filter(Boolean)
        : [];
      setAllPermissions(normalizedPerms);
    } catch (err: any) {
      setMatrixError(err?.message || "Failed to load roles & permissions");
    } finally {
      setMatrixLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const data = await apiRequest<ManagedUser[]>("/auth/users");
      setUsers(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setUsersError(err?.message || "Failed to load user accounts");
    } finally {
      setUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMatrix();
    void loadUsers();
  }, [loadMatrix, loadUsers]);

  const roleColumns = useMemo(
    () => (roles.length > 0 ? roles.map((r) => r.role) : FALLBACK_ROLES),
    [roles]
  );

  const rolePermSet = useMemo(
    () =>
      new Map(
        roles.map((r) => {
          const perms = Array.isArray(r.permissions)
            ? r.permissions
            : r.permissions && typeof r.permissions === "object"
            ? Object.keys(r.permissions).filter((k) =>
                Boolean((r.permissions as unknown as Record<string, unknown>)[k])
              )
            : [];
          return [r.role, new Set(perms)];
        })
      ),
    [roles]
  );

  const activeSuperAdminCount = useMemo(
    () => users.filter((u) => u.role === "SUPER_ADMIN" && u.isActive).length,
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (statusFilter === "ACTIVE" && !u.isActive) return false;
      if (statusFilter === "INACTIVE" && u.isActive) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.employee?.employeeCode || "").toLowerCase().includes(q) ||
        (u.employee?.department?.name || "").toLowerCase().includes(q) ||
        (u.employee?.designation?.title || "").toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    const { target, nextRole } = pendingRoleChange;
    setSavingUserId(target.id);
    try {
      const updated = await apiRequest<ManagedUser>(`/auth/users/${target.id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, role: updated.role } : u))
      );
      setDraftRoles((prev) => {
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
      toast.success(
        `Updated ${target.name}'s role to ${formatRoleLabel(updated.role)}. Active session revoked.`
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to update user role.");
    } finally {
      setSavingUserId(null);
      setPendingRoleChange(null);
    }
  };

  const resetUserFilters = () => {
    setSearchQuery("");
    setRoleFilter("ALL");
    setStatusFilter("ALL");
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            Users, Roles &amp; Permissions
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            Assign user roles and review the live RBAC permissions matrix synced from the backend.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void loadUsers();
            void loadMatrix();
          }}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh
        </Button>
      </div>

      <Tabs
        defaultValue="users"
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as "users" | "matrix")}
      >
        <TabList className="bg-white rounded-2xl border border-[#DDE3EA] px-2 pt-1 shadow-2xs">
          <TabTrigger value="users" badge={users.length}>
            <UserCog className="w-4 h-4" />
            <span>User Role Assignment</span>
          </TabTrigger>
          <TabTrigger value="matrix" badge={allPermissions.length}>
            <Shield className="w-4 h-4" />
            <span>Permissions Matrix</span>
          </TabTrigger>
        </TabList>

        {/* TAB 1: USER ROLE ASSIGNMENT */}
        <TabContent value="users" className="space-y-4 pt-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-[#DDE3EA] p-3.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#697586]">Total Accounts</span>
                <Users className="w-4 h-4 text-[#111312]" />
              </div>
              <p className="text-2xl font-bold text-[#1B2430] mt-2 tabular-nums">{users.length}</p>
            </div>
            <div className="bg-white rounded-2xl border border-[#DDE3EA] p-3.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#697586]">Active Super Admins</span>
                <Shield className="w-4 h-4 text-[#C62828]" />
              </div>
              <p className="text-2xl font-bold text-[#1B2430] mt-2 tabular-nums">
                {activeSuperAdminCount}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#DDE3EA] p-3.5 shadow-2xs">
              <span className="text-xs font-semibold text-[#697586]">HR Admins</span>
              <p className="text-2xl font-bold text-[#1B2430] mt-2 tabular-nums">
                {users.filter((u) => u.role === "HR_ADMIN").length}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#DDE3EA] p-3.5 shadow-2xs">
              <span className="text-xs font-semibold text-[#697586]">Managers</span>
              <p className="text-2xl font-bold text-[#1B2430] mt-2 tabular-nums">
                {users.filter((u) => u.role === "MANAGER").length}
              </p>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="bg-white p-3.5 rounded-2xl border border-[#DDE3EA] shadow-2xs flex items-center gap-3 flex-wrap justify-between">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-3.5 h-3.5 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, employee code, or department..."
                className="w-full h-8.5 pl-9 pr-3 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] placeholder-[#697586] focus:bg-white focus:outline-none focus:border-[#111312] transition-all"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312]"
              >
                <option value="ALL">All Roles</option>
                {roleColumns.map((role) => (
                  <option key={role} value={role}>
                    {formatRoleLabel(role)}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}
                className="h-8.5 px-2.5 text-xs bg-[#F7F9FB] border border-[#DDE3EA] rounded-xl text-[#1B2430] focus:bg-white focus:outline-none focus:border-[#111312]"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              {(searchQuery || roleFilter !== "ALL" || statusFilter !== "ALL") && (
                <button
                  type="button"
                  onClick={resetUserFilters}
                  className="h-8.5 px-2.5 text-xs text-[#697586] hover:text-[#1B2430] hover:bg-[#F7F9FB] rounded-lg flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Users Table */}
          <Card>
            <CardContent className="p-0">
              {usersLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading user accounts...</span>
                </div>
              ) : usersError ? (
                <div className="py-8 px-4 text-center text-xs text-red-600">{usersError}</div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-12 px-4 text-center text-xs text-[#697586]">
                  No user accounts match the current filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F7F9FB] border-b border-[#DDE3EA] text-[11px] uppercase tracking-wider text-[#697586] font-semibold">
                        <th className="py-3.5 px-4">User</th>
                        <th className="py-3.5 px-4">Employee</th>
                        <th className="py-3.5 px-4">Department / Designation</th>
                        <th className="py-3.5 px-4">Last Login</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Current Role</th>
                        <th className="py-3.5 px-4 text-right">Assign Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF1F6]">
                      {filteredUsers.map((u) => {
                        const selectedRole = draftRoles[u.id] ?? u.role;
                        const hasChange = selectedRole !== u.role;
                        const isLastSuperAdmin =
                          u.role === "SUPER_ADMIN" && u.isActive && activeSuperAdminCount <= 1;
                        const isSaving = savingUserId === u.id;

                        return (
                          <tr key={u.id} className="hover:bg-[#F7F9FB]/80 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <Avatar
                                  src={u.employee?.avatar || undefined}
                                  name={u.name}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#1B2430] truncate">{u.name}</p>
                                  <p className="text-[11px] text-[#697586] truncate">{u.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-[#4B5D6B]">
                              {u.employee?.employeeCode || "—"}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-medium text-[#1B2430]">
                                {u.employee?.department?.name || "—"}
                              </p>
                              <p className="text-[11px] text-[#697586]">
                                {u.employee?.designation?.title || "—"}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-[#697586] whitespace-nowrap">
                              {u.lastLoginAt ? formatDate(u.lastLoginAt.slice(0, 10)) : "Never"}
                            </td>
                            <td className="py-3 px-4">
                              <Badge variant={u.isActive ? "success" : "neutral"} size="sm" dot>
                                {u.isActive ? "Active" : "Inactive"}
                              </Badge>
                            </td>
                            <td className="py-3 px-4">
                              <Badge variant={getRoleBadgeVariant(u.role)} size="sm">
                                {formatRoleLabel(u.role)}
                              </Badge>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-2">
                                <select
                                  aria-label={`Assign role for ${u.name}`}
                                  value={selectedRole}
                                  disabled={isLastSuperAdmin || isSaving}
                                  title={
                                    isLastSuperAdmin
                                      ? "Cannot change the role of the last active Super Admin"
                                      : undefined
                                  }
                                  onChange={(e) => {
                                    const next = e.target.value as UserRole;
                                    setDraftRoles((prev) => {
                                      if (next === u.role) {
                                        const copy = { ...prev };
                                        delete copy[u.id];
                                        return copy;
                                      }
                                      return { ...prev, [u.id]: next };
                                    });
                                  }}
                                  className="h-8 px-2 text-xs bg-white border border-[#DDE3EA] rounded-lg text-[#1B2430] disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:border-[#111312]"
                                >
                                  {roleColumns.map((role) => (
                                    <option key={role} value={role}>
                                      {formatRoleLabel(role)}
                                    </option>
                                  ))}
                                </select>
                                {hasChange && !isLastSuperAdmin && (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    isLoading={isSaving}
                                    onClick={() =>
                                      setPendingRoleChange({ target: u, nextRole: selectedRole })
                                    }
                                    className="h-8 px-2.5 text-xs font-semibold"
                                  >
                                    Assign
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabContent>

        {/* TAB 2: PERMISSIONS MATRIX */}
        <TabContent value="matrix" className="space-y-4 pt-4">
          {/* Active Persona Simulator Banner */}
          <div className="p-5 sm:p-6 bg-[#111312] text-white rounded-3xl shadow-[0_8px_24px_rgba(3,45,66,0.12)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center font-bold text-white shrink-0 border border-white/15">
                <Shield className="w-5 h-5 text-[#62D84E]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-white/70 uppercase tracking-wider">
                    Current Active Persona:
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white/15 text-[#62D84E] border border-white/20">
                    {user?.role ? formatRoleLabel(user.role) : "—"}
                  </span>
                </div>
                <p className="text-xs text-white/80 mt-0.5">
                  Simulating session as <strong className="text-white">{user?.name}</strong> (
                  {user?.email})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {roleColumns.map((r) => {
                const isActive = user?.role === r;
                return (
                  <button
                    key={r}
                    onClick={() => switchRole(r)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 ${
                      isActive
                        ? "bg-[#62D84E] text-[#111312] shadow-[0_4px_16px_rgba(98,216,78,0.32)] font-bold"
                        : "bg-white/10 text-white/80 hover:bg-white/20 hover:text-white border border-white/10"
                    }`}
                  >
                    {isActive && <Check className="w-3.5 h-3.5 text-[#111312]" />}
                    <span>{formatRoleLabel(r)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Permissions Matrix Card */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Enterprise Permissions Matrix</CardTitle>
                <p className="text-xs text-gray-500 mt-0.5">
                  {allPermissions.length} permissions across {roleColumns.length} roles (synced from
                  backend).
                </p>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {matrixLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading permissions matrix...</span>
                </div>
              ) : matrixError ? (
                <div className="py-8 px-4 text-center text-xs text-red-600">{matrixError}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-gray-50/80 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                        <th className="py-3.5 px-4">Permission Key</th>
                        {roleColumns.map((role) => (
                          <th key={role} className="py-3.5 px-4 text-center">
                            {formatRoleLabel(role)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-xs">
                      {allPermissions.map((perm) => (
                        <tr key={perm} className="hover:bg-gray-50/70 transition-colors">
                          <td className="py-3 px-4 font-mono font-medium text-gray-900">{perm}</td>
                          {roleColumns.map((role) => {
                            const allowed = rolePermSet.get(role)?.has(perm) ?? false;
                            return (
                              <td key={role} className="py-3 px-4 text-center">
                                {allowed ? (
                                  <Check className="w-4 h-4 text-emerald-600 mx-auto" />
                                ) : (
                                  <X className="w-4 h-4 text-gray-300 mx-auto" />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabContent>
      </Tabs>

      <ConfirmDialog
        isOpen={!!pendingRoleChange}
        onClose={() => setPendingRoleChange(null)}
        onConfirm={() => void handleConfirmRoleChange()}
        title="Confirm Role Change"
        description={
          pendingRoleChange
            ? `Change ${pendingRoleChange.target.name}'s role from ${formatRoleLabel(
                pendingRoleChange.target.role
              )} to ${formatRoleLabel(
                pendingRoleChange.nextRole
              )}? Their active session will be revoked immediately so the new permissions take effect on next sign-in.`
            : ""
        }
        confirmText="Change Role"
        variant="warning"
      />
    </div>
  );
}
