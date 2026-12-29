import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useHrms } from "../../lib/hrmsContext";
import { Employee } from "../../types/hrms";
import {
  getLeaderDisplayLabel,
  getSeniorManagerCandidates,
  isManagementDepartment,
  isVisibleOrgEmployee,
} from "../../lib/orgUtils";

function formatDisplayName(e: Employee, duplicateFirstNames: Set<string>): string {
  const first = e.firstName?.trim() || "";
  const full = `${first} ${e.lastName || ""}`.trim();
  if (duplicateFirstNames.has(first.toLowerCase())) {
    return full;
  }
  return first || full;
}

export function OrganizationPage() {
  const { company, departments, designations, employees } = useHrms();
  const navigate = useNavigate();

  const { leaderBranches, unassigned, duplicateFirstNames, desigById, empById } = useMemo(() => {
    const deptById = new Map(departments.map((d) => [d.id, d]));
    const desigMap = new Map(designations.map((d) => [d.id, d.title]));
    const mgmtDeptIds = new Set(
      departments.filter(isManagementDepartment).map((d) => d.id)
    );
    const activeEmployees = employees.filter(isVisibleOrgEmployee);
    const employeeMap = new Map(activeEmployees.map((e) => [e.id, e]));
    const staffEmployees = activeEmployees.filter((e) => !mgmtDeptIds.has(e.departmentId));

    const firstCounts = new Map<string, number>();
    for (const emp of staffEmployees) {
      const f = (emp.firstName || "").trim().toLowerCase();
      if (f) firstCounts.set(f, (firstCounts.get(f) || 0) + 1);
    }
    const dupFirsts = new Set(
      Array.from(firstCounts.entries())
        .filter(([, count]) => count > 1)
        .map(([name]) => name)
    );

    // Show Management leaders who have at least one employee assigned as senior reporting manager
    // (fallback: show all active Management leaders when none are assigned yet)
    const leaders = getSeniorManagerCandidates(employees, departments);
    const assignedLeaderIds = new Set(
      staffEmployees
        .map((e) => e.secondaryManagerId)
        .filter((id): id is string => Boolean(id))
    );

    const visibleLeaders =
      assignedLeaderIds.size > 0
        ? leaders.filter((l) => assignedLeaderIds.has(l.id))
        : leaders;

    const visibleLeaderIdSet = new Set(visibleLeaders.map((l) => l.id));

    const branches = visibleLeaders.map((leader) => {
      const directReports = staffEmployees.filter(
        (e) => e.secondaryManagerId === leader.id
      );

      // Group assigned employees by department from DB
      const deptMap = new Map<string, { id: string; label: string; members: Employee[] }>();
      for (const emp of directReports) {
        const dept = deptById.get(emp.departmentId);
        const label = dept ? dept.name.trim() : "Other";
        if (!deptMap.has(emp.departmentId)) {
          deptMap.set(emp.departmentId, { id: emp.departmentId, label, members: [] });
        }
        deptMap.get(emp.departmentId)!.members.push(emp);
      }

      const sortByName = (a: Employee, b: Employee) =>
        `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);

      const depts = Array.from(deptMap.values())
        .map((d) => {
          const memberIds = new Set(d.members.map((m) => m.id));
          // A team lead is a member inside this department who manages at least one other member in it
          const leadIds = new Set<string>();
          for (const m of d.members) {
            if (m.managerId && m.managerId !== m.id && memberIds.has(m.managerId)) {
              leadIds.add(m.managerId);
            }
          }
          const leads = d.members.filter((m) => leadIds.has(m.id)).sort(sortByName);
          const managedByLead = d.members
            .filter((m) => !leadIds.has(m.id) && m.managerId && leadIds.has(m.managerId))
            .sort(sortByName);
          const others = d.members
            .filter((m) => !leadIds.has(m.id) && (!m.managerId || !leadIds.has(m.managerId)))
            .sort(sortByName);

          return {
            ...d,
            members: [...d.members].sort(sortByName),
            leads,
            leadGroups: leads.map((lead) => ({
              lead,
              reports: managedByLead.filter((m) => m.managerId === lead.id),
            })),
            others,
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label));

      const desigTitle = desigMap.get(leader.designationId) || "Management";

      return {
        leader,
        label: getLeaderDisplayLabel(leader),
        subtitle: desigTitle,
        depts,
      };
    });

    const notAssigned = staffEmployees
      .filter((e) => !e.secondaryManagerId || !visibleLeaderIdSet.has(e.secondaryManagerId))
      .sort((a, b) =>
        `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
      );

    return {
      leaderBranches: branches,
      unassigned: notAssigned,
      duplicateFirstNames: dupFirsts,
      desigById: desigMap,
      empById: employeeMap,
    };
  }, [departments, designations, employees]);

  const getEmpTitle = (emp: Employee) => {
    const full = `${emp.firstName} ${emp.lastName}`.trim();
    const desig = desigById.get(emp.designationId);
    const mgr = emp.managerId ? empById.get(emp.managerId) : undefined;
    const parts = [full];
    if (desig) parts.push(desig);
    if (mgr) parts.push(`Reports to ${mgr.firstName} ${mgr.lastName}`);
    return parts.join(" • ");
  };

  const gridColsTemplate = leaderBranches
    .map((b) => `${Math.max(b.depts.length, 1)}fr`)
    .join(" ");

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-4 py-6 sm:px-6 sm:py-8 overflow-x-auto">
        <div className="w-full min-w-[960px] flex flex-col items-center">
          {/* Root Node */}
          <div className="px-7 py-2.5 rounded-xl bg-neutral-900 text-white text-xs sm:text-sm font-bold tracking-[0.14em] uppercase shadow-sm">
            {company?.name || "Organization"}
          </div>

          {/* Stem from Root to Leader Horizontal Bar */}
          {leaderBranches.length > 0 && (
            <>
              <div style={{ width: 1.5, height: 28, backgroundColor: "#94A3B8" }} />

              {/* Leaders Tier (fully dynamic widths matching each leader's dept count) */}
              <div
                className="w-full relative"
                style={{
                  display: "grid",
                  gridTemplateColumns: gridColsTemplate || "1fr",
                }}
              >
                {leaderBranches.map((branch, leaderIdx) => {
                  const isFirst = leaderIdx === 0;
                  const isLast = leaderIdx === leaderBranches.length - 1;
                  const colCount = branch.depts.length;

                  return (
                    <div key={branch.leader.id} className="flex flex-col items-center relative">
                      {/* Horizontal connector bar spanning sibling leaders */}
                      {leaderBranches.length > 1 && !isFirst && (
                        <div
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            right: "50%",
                            height: 1.5,
                            backgroundColor: "#94A3B8",
                          }}
                        />
                      )}
                      {leaderBranches.length > 1 && !isLast && (
                        <div
                          style={{
                            position: "absolute",
                            top: 0,
                            left: "50%",
                            right: 0,
                            height: 1.5,
                            backgroundColor: "#94A3B8",
                          }}
                        />
                      )}

                      {/* Vertical stem down to Leader node */}
                      <div style={{ width: 1.5, height: 24, backgroundColor: "#94A3B8" }} />

                      {/* Leader Node */}
                      <button
                        type="button"
                        onClick={() => navigate(`/people/employees/${branch.leader.id}`)}
                        className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-300 hover:border-neutral-900 hover:bg-slate-100 transition-colors text-center min-w-[140px] cursor-pointer"
                      >
                        <div className="text-xs font-bold tracking-wider text-neutral-900 whitespace-nowrap">
                          {branch.label}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                          {branch.subtitle}
                        </div>
                      </button>

                      {/* Departments Tier */}
                      {colCount > 0 ? (
                        <>
                          <div style={{ width: 1.5, height: 24, backgroundColor: "#94A3B8" }} />
                          <div
                            className="w-full relative flex-1"
                            style={{
                              display: "grid",
                              gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
                              alignItems: "stretch",
                            }}
                          >
                            {branch.depts.map((dept, deptIdx) => {
                              const isFirstDept = deptIdx === 0;
                              const isLastDept = deptIdx === colCount - 1;

                              return (
                                <div
                                  key={dept.id}
                                  className="flex flex-col items-center relative px-1.5 h-full"
                                >
                                  {colCount > 1 && !isFirstDept && (
                                    <div
                                      style={{
                                        position: "absolute",
                                        top: 0,
                                        left: 0,
                                        right: "50%",
                                        height: 1.5,
                                        backgroundColor: "#94A3B8",
                                      }}
                                    />
                                  )}
                                  {colCount > 1 && !isLastDept && (
                                    <div
                                      style={{
                                        position: "absolute",
                                        top: 0,
                                        left: "50%",
                                        right: 0,
                                        height: 1.5,
                                        backgroundColor: "#94A3B8",
                                      }}
                                    />
                                  )}

                                  <div
                                    style={{
                                      width: 1.5,
                                      height: 22,
                                      backgroundColor: "#94A3B8",
                                      flexShrink: 0,
                                    }}
                                  />

                                  <div className="w-full min-h-[38px] py-1.5 px-2 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-center shrink-0">
                                    <span className="text-[10px] font-bold tracking-wider uppercase leading-tight text-slate-800">
                                      {dept.label}
                                    </span>
                                  </div>

                                  <div
                                    style={{
                                      width: 1.5,
                                      height: 16,
                                      backgroundColor: "#94A3B8",
                                      flexShrink: 0,
                                    }}
                                  />

                                  <div className="w-full flex-1 rounded-xl border border-slate-200 bg-white py-2 px-1.5 flex flex-col gap-0.5">
                                    {dept.leadGroups.length > 0 ? (
                                      <>
                                        {dept.leadGroups.map((group, gIdx) => (
                                          <div
                                            key={group.lead.id}
                                            className={
                                              gIdx > 0
                                                ? "border-t border-slate-100 mt-1.5 pt-1.5 flex flex-col gap-0.5"
                                                : "flex flex-col gap-0.5"
                                            }
                                          >
                                            <button
                                              type="button"
                                              onClick={() =>
                                                navigate(`/people/employees/${group.lead.id}`)
                                              }
                                              title={getEmpTitle(group.lead)}
                                              className="w-full px-1.5 py-1 rounded-md text-center hover:bg-slate-100 transition-colors"
                                            >
                                              <div className="text-xs font-semibold text-neutral-900 truncate">
                                                {formatDisplayName(group.lead, duplicateFirstNames)}
                                              </div>
                                              <div className="text-[10px] font-medium text-slate-400 leading-tight">
                                                Lead
                                              </div>
                                            </button>
                                            <div className="border-t border-slate-100 my-1" />
                                            {group.reports.map((emp) => (
                                              <button
                                                key={emp.id}
                                                type="button"
                                                onClick={() =>
                                                  navigate(`/people/employees/${emp.id}`)
                                                }
                                                title={getEmpTitle(emp)}
                                                className="w-full px-1.5 py-1 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-neutral-900 transition-colors text-center truncate"
                                              >
                                                {formatDisplayName(emp, duplicateFirstNames)}
                                              </button>
                                            ))}
                                          </div>
                                        ))}
                                        {dept.others.length > 0 && (
                                          <div className="border-t border-dashed border-slate-200 mt-1.5 pt-1.5 flex flex-col gap-0.5">
                                            {dept.others.map((emp) => (
                                              <button
                                                key={emp.id}
                                                type="button"
                                                onClick={() =>
                                                  navigate(`/people/employees/${emp.id}`)
                                                }
                                                title={getEmpTitle(emp)}
                                                className="w-full px-1.5 py-1 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-neutral-900 transition-colors text-center truncate"
                                              >
                                                {formatDisplayName(emp, duplicateFirstNames)}
                                              </button>
                                            ))}
                                          </div>
                                        )}
                                      </>
                                    ) : (
                                      dept.members.map((emp) => (
                                        <button
                                          key={emp.id}
                                          type="button"
                                          onClick={() => navigate(`/people/employees/${emp.id}`)}
                                          title={getEmpTitle(emp)}
                                          className="w-full px-1.5 py-1 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-neutral-900 transition-colors text-center truncate"
                                        >
                                          {formatDisplayName(emp, duplicateFirstNames)}
                                        </button>
                                      ))
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <p className="text-[11px] text-slate-400 mt-4">No staff assigned yet</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Shown only while any active employee does not yet have a Senior Reporting Manager */}
      {unassigned.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-700 mb-3">
            Unassigned ({unassigned.length}) — open any profile and set{" "}
            <span className="text-neutral-900">Senior Reporting Manager</span> to place them in the tree above.
          </p>
          <div className="flex flex-wrap gap-2">
            {unassigned.map((emp) => (
              <button
                key={emp.id}
                type="button"
                onClick={() => navigate(`/people/employees/${emp.id}`)}
                className="px-3 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:border-slate-300 transition-colors"
              >
                {emp.firstName} {emp.lastName}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
