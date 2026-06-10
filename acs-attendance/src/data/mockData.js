// ─────────────────────────────────────────────────────────────────────────────
// mockData.js
// Replace these with real API responses from your backend.
// ─────────────────────────────────────────────────────────────────────────────

export const DAILY_LOGS = [
  { id: "ACS001", name: "Arjun Mehta",       department: "Engineering",  firstIn: "08:52", lastOut: "18:10", hours: "9h 18m", status: "In-Office" },
  { id: "ACS002", name: "Priya Nair",        department: "Design",       firstIn: "09:03", lastOut: "17:55", hours: "8h 52m", status: "In-Office" },
  { id: "ACS003", name: "Rahul Sharma",      department: "DevOps",       firstIn: "—",     lastOut: "—",     hours: "—",      status: "WFH"       },
  { id: "ACS004", name: "Sneha Krishnan",    department: "HR",           firstIn: "09:30", lastOut: "18:30", hours: "9h 00m", status: "In-Office" },
  { id: "ACS005", name: "Vikram Anand",      department: "Sales",        firstIn: "—",     lastOut: "—",     hours: "—",      status: "Absent"    },
  { id: "ACS006", name: "Deepa Rajan",       department: "Engineering",  firstIn: "10:15", lastOut: "19:00", hours: "8h 45m", status: "In-Office" },
  { id: "ACS007", name: "Arun Pillai",       department: "Finance",      firstIn: "08:40", lastOut: "17:40", hours: "9h 00m", status: "In-Office" },
  { id: "ACS008", name: "Kavitha Sundaram",  department: "Marketing",    firstIn: "—",     lastOut: "—",     hours: "—",      status: "WFH"       },
  { id: "ACS009", name: "Manoj Iyer",        department: "Engineering",  firstIn: "10:22", lastOut: "—",     hours: "—",      status: "In-Office" },
  { id: "ACS010", name: "Lakshmi Venkat",    department: "Product",      firstIn: "—",     lastOut: "—",     hours: "—",      status: "Absent"    },
  { id: "ACS011", name: "Sanjay Kumar",      department: "Engineering",  firstIn: "09:58", lastOut: "18:50", hours: "8h 52m", status: "In-Office" },
  { id: "ACS012", name: "Ananya Bose",       department: "Design",       firstIn: "—",     lastOut: "—",     hours: "—",      status: "WFH"       },
];

export const MONTHLY_DATA = [
  { id: "ACS001", name: "Arjun Mehta",      month: "May 2025", workingDays: 22, present: 20, leaves: 1, wfhDays: 1,  attendancePct: 95  },
  { id: "ACS002", name: "Priya Nair",       month: "May 2025", workingDays: 22, present: 18, leaves: 2, wfhDays: 2,  attendancePct: 91  },
  { id: "ACS003", name: "Rahul Sharma",     month: "May 2025", workingDays: 22, present: 14, leaves: 3, wfhDays: 5,  attendancePct: 86  },
  { id: "ACS004", name: "Sneha Krishnan",   month: "May 2025", workingDays: 22, present: 21, leaves: 0, wfhDays: 1,  attendancePct: 100 },
  { id: "ACS005", name: "Vikram Anand",     month: "May 2025", workingDays: 22, present: 16, leaves: 4, wfhDays: 2,  attendancePct: 82  },
  { id: "ACS006", name: "Deepa Rajan",      month: "May 2025", workingDays: 22, present: 19, leaves: 1, wfhDays: 2,  attendancePct: 95  },
  { id: "ACS007", name: "Arun Pillai",      month: "May 2025", workingDays: 22, present: 22, leaves: 0, wfhDays: 0,  attendancePct: 100 },
  { id: "ACS008", name: "Kavitha Sundaram", month: "May 2025", workingDays: 22, present: 15, leaves: 2, wfhDays: 5,  attendancePct: 91  },
  { id: "ACS009", name: "Manoj Iyer",       month: "May 2025", workingDays: 22, present: 17, leaves: 2, wfhDays: 3,  attendancePct: 91  },
  { id: "ACS010", name: "Lakshmi Venkat",   month: "May 2025", workingDays: 22, present: 13, leaves: 6, wfhDays: 3,  attendancePct: 73  },
  { id: "ACS011", name: "Sanjay Kumar",     month: "May 2025", workingDays: 22, present: 20, leaves: 1, wfhDays: 1,  attendancePct: 95  },
  { id: "ACS012", name: "Ananya Bose",      month: "May 2025", workingDays: 22, present: 16, leaves: 1, wfhDays: 5,  attendancePct: 95  },
];
