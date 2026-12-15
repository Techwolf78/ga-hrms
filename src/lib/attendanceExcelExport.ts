import * as XLSX from "xlsx";
import { AttendanceRecord, Employee, LeaveRequest, SalaryStructure } from "../types/hrms";

export function exportMonthlyAttendanceExcel(params: {
  monthStr: string; // YYYY-MM
  employees: Employee[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  salaryStructures: SalaryStructure[];
}) {
  const { monthStr, employees, attendance, leaveRequests, salaryStructures } = params;
  const [yearStr, mStr] = monthStr.split("-");
  const year = Number(yearStr) || new Date().getFullYear();
  const monthIdx = Math.max(0, (Number(mStr) || 1) - 1);
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const shortMonthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const monthName = monthNames[monthIdx] || "Month";
  const shortMonth = shortMonthNames[monthIdx] || "Mon";
  const shortYear = String(year).slice(-2);
  const todayFormatted = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });

  const activeEmployees = employees
    .filter((e) => e.status === "ACTIVE" || e.status === "PROBATION")
    .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));

  const caRows: unknown[][] = [
    [`Date ${todayFormatted}`],
    [`${monthName} Month Attendance (${year})`],
    ["Full Time Employees"],
    ["S.No.", "Employee Id", "Employee Name", "Working Days", "Paid Days", "Over Time ", "New Salary Total CTC  monthly"],
  ];

  const fullRows: unknown[][] = [
    [`Date ${todayFormatted}`],
    [`${monthName} Month Attendance (${year})`],
    ["Full Time Employees"],
    [
      "S.No.",
      "Employee Id",
      "Employee Name",
      "Working Days",
      "Paid Days",
      "Leaves",
      "Late Marks",
      "LWP (Due to Late Mark)",
      "LWP ",
      "Total LWP",
      "Over Time ",
      "New Salary Total CTC  monthly",
    ],
  ];

  activeEmployees.forEach((emp, idx) => {
    const empAtt = attendance.filter(
      (a) => a.employeeId === emp.id && a.date.startsWith(monthStr)
    );
    const lateMarks = empAtt.filter(
      (a) => a.status === "LATE" || (a.lateMinutes ?? 0) > 0
    ).length;
    const absentDays = empAtt.filter((a) => a.status === "ABSENT").length;
    const halfDays = empAtt.filter((a) => a.status === "HALF_DAY").length;

    const approvedLeaves = leaveRequests
      .filter(
        (l) =>
          l.employeeId === emp.id &&
          l.status === "APPROVED" &&
          l.fromDate.startsWith(monthStr)
      )
      .reduce((sum, l) => sum + l.days, 0);

    // Leave Policy 2027: 1st & 2nd late = 0 deduction; 3rd = 1 day; 4th+ = 0.5 day each
    let lwpLate = 0;
    if (lateMarks >= 3) {
      lwpLate = 1 + (lateMarks - 3) * 0.5;
    }

    const lwp = absentDays + halfDays * 0.5;
    const totalLwp = lwp + lwpLate;
    const paidDays = Math.max(0, daysInMonth - totalLwp);

    const salary = salaryStructures.find(
      (s) => s.employeeId === emp.id || s.employeeId === emp.employeeCode
    );
    const monthlyCtc = salary?.monthlyCtc || emp.monthlyCtc || 0;
    const fullName = `${emp.firstName} ${emp.lastName}`.trim();

    caRows.push([
      idx + 1,
      emp.employeeCode,
      fullName,
      daysInMonth,
      paidDays,
      0,
      monthlyCtc || null,
    ]);

    fullRows.push([
      idx + 1,
      emp.employeeCode,
      fullName,
      daysInMonth,
      paidDays,
      approvedLeaves,
      lateMarks,
      lwpLate,
      lwp,
      totalLwp,
      0,
      monthlyCtc || null,
    ]);
  });

  const wb = XLSX.utils.book_new();
  const wsCa = XLSX.utils.aoa_to_sheet(caRows);
  const wsFull = XLSX.utils.aoa_to_sheet(fullRows);

  wsCa["!cols"] = [
    { wch: 8 },
    { wch: 14 },
    { wch: 28 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
    { wch: 28 },
  ];

  wsFull["!cols"] = [
    { wch: 8 },
    { wch: 14 },
    { wch: 28 },
    { wch: 15 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 24 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 28 },
  ];

  XLSX.utils.book_append_sheet(wb, wsCa, `${shortMonth} ${shortYear} CA`);
  XLSX.utils.book_append_sheet(wb, wsFull, `${shortMonth} ${shortYear} `);

  XLSX.writeFile(wb, `Attendance ${shortMonth} ${shortYear}.xlsx`);
}

