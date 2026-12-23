import { useEffect, useState } from "react";
import { Shield, Check, X, Loader2 } from "lucide-react";
import { useAuth } from "../../lib/authContext";
import { apiRequest } from "../../lib/apiClient";
import { UserRole } from "../../types/hrms";
import { Card, CardHeader, CardTitle, CardContent } from "../../components/ui/Card";

interface RoleEntry {
  role: UserRole;
  permissions: string[];
}

export function UsersRolesPage() {
  const { user, switchRole } = useAuth();
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [allPermissions, setAllPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiRequest<RoleEntry[]>("/system/roles"),
      apiRequest<string[]>("/system/permissions"),
    ])
      .then(([roleData, permData]) => {
        if (cancelled) return;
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
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || "Failed to load roles & permissions");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const roleColumns = roles.length > 0
    ? roles.map((r) => r.role)
    : (["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"] as UserRole[]);

  const rolePermSet = new Map(
    roles.map((r) => {
      const perms = Array.isArray(r.permissions)
        ? r.permissions
        : r.permissions && typeof r.permissions === "object"
        ? Object.keys(r.permissions).filter((k) => Boolean((r.permissions as unknown as Record<string, unknown>)[k]))
        : [];
      return [r.role, new Set(perms)];
    })
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DDE3EA] shadow-[0_2px_16px_rgba(3,45,66,0.03)] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#111312] tracking-tight">
            Role-Based Access Control (RBAC) &amp; Permissions
          </h1>
          <p className="text-xs text-[#4B5D6B] mt-0.5">
            Live permission matrix loaded directly from the backend RBAC configuration.
          </p>
        </div>
      </div>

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
                {user?.role.replace("_", " ")}
              </span>
            </div>
            <p className="text-xs text-white/80 mt-0.5">
              Simulating session as <strong className="text-white">{user?.name}</strong> ({user?.email})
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
                <span>{r.replace("_", " ")}</span>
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
              {allPermissions.length} permissions across {roleColumns.length} roles (synced from backend).
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading permissions matrix...</span>
            </div>
          ) : error ? (
            <div className="py-8 px-4 text-center text-xs text-red-600">{error}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                    <th className="py-3.5 px-4">Permission Key</th>
                    {roleColumns.map((role) => (
                      <th key={role} className="py-3.5 px-4 text-center">
                        {role.replace("_", " ")}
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
    </div>
  );
}
