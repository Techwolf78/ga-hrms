import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useHrms } from "../../lib/hrmsContext";
import { Employee } from "../../types/hrms";

interface DeptGroup {
  key: string;
  label: string;
  matchDepts: string[];
  preferredOrder: string[];
}

interface LeaderBranch {
  key: string;
  label: string;
  subtitle: string;
  matchEmployee: (e: Employee) => boolean;
  departments: DeptGroup[];
}

const ORG_TREE: LeaderBranch[] = [
  {
    key: "sb",
    label: "SB SIR",
    subtitle: "Founder & Director",
    matchEmployee: (e) =>
      e.employeeCode === "GA01" ||
      `${e.firstName} ${e.lastName}`.toLowerCase().includes("shashi bhat"),
    departments: [
      {
        key: "placement",
        label: "PLACEMENT",
        matchDepts: ["corporate relations", "placement"],
        preferredOrder: [
          "shruti das",
          "shravani",
          "pratham",
          "gayatri",
          "arya",
          "albina",
          "rizwana",
        ],
      },
      {
        key: "sales",
        label: "SALES",
        matchDepts: ["business development", "sales"],
        preferredOrder: ["pareekshit", "navneet", "abhirup", "aditya"],
      },
    ],
  },
  {
    key: "ummi",
    label: "UMMI MA'AM",
    subtitle: "Co-Founder",
    matchEmployee: (e) =>
      e.employeeCode === "GA03" ||
      `${e.firstName} ${e.lastName}`.toLowerCase().includes("ummeaiman"),
    departments: [
      {
        key: "ld-ummi",
        label: "L&D",
        matchDepts: ["learning & development", "learning and development", "l&d"],
        preferredOrder: [
          "neha",
          "shruti borse",
          "mrittika",
          "rushabh",
          "swapnil",
          "monika",
          "aaditi",
        ],
      },
      {
        key: "dm-ummi",
        label: "DM",
        matchDepts: ["digital marketing", "dm"],
        preferredOrder: ["nasim", "pradnya", "laxman", "prakriti", "atharv"],
      },
    ],
  },
  {
    key: "nazir",
    label: "NAZIR SIR",
    subtitle: "Business Delivery Head",
    matchEmployee: (e) =>
      e.employeeCode === "GA85" ||
      `${e.firstName} ${e.lastName}`.toLowerCase().includes("nazir"),
    departments: [
      {
        key: "hr",
        label: "HR",
        matchDepts: ["human resources", "hr", "admin"],
        preferredOrder: [
          "anvita pawar",
          "shakeel",
          "sukhram",
          "jagdish",
          "arjun",
        ],
      },
      {
        key: "it",
        label: "IT",
        matchDepts: ["information technology", "it"],
        preferredOrder: ["ajay pawar", "dipratna", "sumedh", "gaurav", "ajay g"],
      },
      {
        key: "dm-nazir",
        label: "DM",
        matchDepts: ["digital marketing", "dm"],
        preferredOrder: ["nasim", "pradnya", "laxman", "prakriti", "atharv"],
      },
    ],
  },
];

function isVisibleMember(e: Employee): boolean {
  const status = String(e.status || "").toUpperCase();
  if (status === "EXITED" || status === "INACTIVE" || status === "TERMINATED") {
    return false;
  }
  const code = String(e.employeeCode || "").toLowerCase();
  const fullName = `${e.firstName || ""} ${e.lastName || ""}`.trim().toLowerCase();
  if (code === "superadmin" || fullName === "superadmin hr") {
    return false;
  }
  return true;
}

function formatDisplayName(e: Employee): string {
  const full = `${e.firstName || ""} ${e.lastName || ""}`.trim();
  const lower = full.toLowerCase();
  if (lower === "shruti das" || lower === "shruti borse" || lower === "anvita pawar") {
    return full;
  }
  return e.firstName?.trim() || full;
}

function sortByPreferredOrder(list: Employee[], order: string[]): Employee[] {
  const rank = (emp: Employee) => {
    const full = `${emp.firstName || ""} ${emp.lastName || ""}`.trim().toLowerCase();
    const idx = order.findIndex((key) => full.includes(key));
    return idx === -1 ? 999 : idx;
  };
  return [...list].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
  });
}

export function OrganizationPage() {
  const { departments, employees } = useHrms();
  const navigate = useNavigate();

  const activeEmployees = useMemo(
    () => employees.filter(isVisibleMember),
    [employees]
  );

  const deptIdByName = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const d of departments) {
      const key = d.name.trim().toLowerCase();
      map.set(key, [...(map.get(key) || []), d.id]);
    }
    return map;
  }, [departments]);

  const resolvedTree = useMemo(() => {
    return ORG_TREE.map((leader) => {
      const leaderEmp = employees.find(leader.matchEmployee);
      const depts = leader.departments.map((dept) => {
        const matchedIds = new Set<string>();
        for (const pattern of dept.matchDepts) {
          for (const [deptName, ids] of deptIdByName.entries()) {
            if (deptName === pattern || (pattern.length >= 4 && deptName.includes(pattern))) {
              ids.forEach((id) => matchedIds.add(id));
            }
          }
        }
        const members = sortByPreferredOrder(
          activeEmployees.filter((emp) => matchedIds.has(emp.departmentId)),
          dept.preferredOrder
        );
        return { ...dept, members };
      });
      return { ...leader, leaderEmp, depts };
    });
  }, [activeEmployees, deptIdByName, employees]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-4 py-6 sm:px-6 sm:py-8 overflow-x-auto">
      <div className="w-full min-w-[960px] flex flex-col items-center">
        {/* Root Node */}
        <div className="px-7 py-2.5 rounded-xl bg-neutral-900 text-white text-xs sm:text-sm font-bold tracking-[0.14em] uppercase shadow-sm">
          GRYPHON ACADEMY
        </div>

        {/* Stem from Root to Leader Horizontal Bar */}
        <div style={{ width: 1.5, height: 28, backgroundColor: "#94A3B8" }} />

        {/* Leaders Tier: 3 columns side-by-side horizontally (2 + 2 + 3 = 7 equal dept widths) */}
        <div
          className="w-full relative"
          style={{ display: "grid", gridTemplateColumns: "2fr 2fr 3fr" }}
        >
          {resolvedTree.map((leader, leaderIdx) => {
            const isFirst = leaderIdx === 0;
            const isLast = leaderIdx === resolvedTree.length - 1;
            const colCount = leader.depts.length;

            return (
              <div key={leader.key} className="flex flex-col items-center relative">
                {/* Horizontal connector bar spanning sibling leaders */}
                {!isFirst && (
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
                {!isLast && (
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
                  onClick={() => {
                    if (leader.leaderEmp) {
                      navigate(`/people/employees/${leader.leaderEmp.id}`);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-300 hover:border-neutral-900 hover:bg-slate-100 transition-colors text-center min-w-[140px] cursor-pointer"
                >
                  <div className="text-xs font-bold tracking-wider text-neutral-900 whitespace-nowrap">
                    {leader.label}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                    {leader.subtitle}
                  </div>
                </button>

                {/* Vertical stem down to Departments Horizontal Bar */}
                <div style={{ width: 1.5, height: 24, backgroundColor: "#94A3B8" }} />

                {/* Departments Tier: equal-width columns side-by-side horizontally */}
                <div
                  className="w-full relative flex-1"
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
                    alignItems: "stretch",
                  }}
                >
                  {leader.depts.map((dept, deptIdx) => {
                    const isFirstDept = deptIdx === 0;
                    const isLastDept = deptIdx === colCount - 1;

                    return (
                      <div key={dept.key} className="flex flex-col items-center relative px-1.5 h-full">
                        {/* Horizontal connector bar spanning sibling departments */}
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

                        {/* Vertical stem down to Department node */}
                        <div style={{ width: 1.5, height: 22, backgroundColor: "#94A3B8", flexShrink: 0 }} />

                        {/* Department Pill */}
                        <div className="w-full py-1.5 px-2 rounded-lg bg-slate-100 border border-slate-200 text-center shrink-0">
                          <span className="text-[11px] font-bold tracking-wider text-slate-800 whitespace-nowrap">
                            {dept.label}
                          </span>
                        </div>

                        {/* Stem from Department to Member List */}
                        <div style={{ width: 1.5, height: 16, backgroundColor: "#94A3B8", flexShrink: 0 }} />

                        {/* Clean Vertical Member List (equal stretched height across all 7 columns) */}
                        <div className="w-full flex-1 rounded-xl border border-slate-200 bg-white py-2 px-1.5 flex flex-col gap-0.5">
                          {dept.members.length === 0 ? (
                            <p className="text-[11px] text-slate-400 text-center py-2">—</p>
                          ) : (
                            dept.members.map((emp) => (
                              <button
                                key={emp.id}
                                type="button"
                                onClick={() => navigate(`/people/employees/${emp.id}`)}
                                title={`${emp.firstName} ${emp.lastName}`}
                                className="w-full px-1.5 py-1 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-neutral-900 transition-colors text-center truncate"
                              >
                                {formatDisplayName(emp)}
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
