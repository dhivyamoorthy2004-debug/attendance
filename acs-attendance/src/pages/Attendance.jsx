// ─────────────────────────────────────────────────────────────────────────────
// pages/Dashboard.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import {
  Users, UserCheck, Home, UserX, Clock, Download,
  Calendar, BarChart3, Activity, TrendingUp,
} from "lucide-react";

import { StatCard } from "../components/ui";
import BiometricUpload from "../components/BiometricUpload";
import DailyLogsTab from "../components/DailyLogsTab";
import MonthlyAnalyticsTab from "../components/MonthlyAnalyticsTab";
import { useDailyLogs, useMonthlyData } from "../hooks/useAttendance";

// Derive today's date string for the API call (e.g. "2025-06-04")
function todayIso() {
  return new Date().toISOString().split("T")[0];
}

// Current month in "YYYY-MM" format (e.g. "2025-06")
function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const TABS = [
  { id: "daily",   label: "Day-to-Day Logs",  Icon: Calendar  },
  { id: "monthly", label: "Monthly Analytics", Icon: BarChart3 },
];

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("daily");

  const { logs, loading: dailyLoading, changeStatus } = useDailyLogs(todayIso());
  const { data: monthlyData, loading: monthlyLoading }  = useMonthlyData(currentMonth());

  // Derived stats from live logs
  const inOffice = logs.filter((r) => r.Status === "In-Office").length;
  const wfh      = logs.filter((r) => r.Status === "WFH").length;
  const absent   = logs.filter((r) => r.Status === "Absent").length;
  

  const stats = [
    {
      icon: Users,      label: "Total Employees",  value: logs.length, sub: "Active headcount",
      accentClass: "slate",
    },
    {
      icon: UserCheck,  label: "Present (Office)", value: inOffice,
      sub: `${logs.length ? Math.round((inOffice / logs.length) * 100) : 0}% in-office`,
      accentClass: "green",
    },
    {
      icon: Home,       label: "Work From Home",   value: wfh,       sub: "Remote today",           accentClass: "blue",
    },
    {
      icon: UserX,      label: "Absent",           value: absent,    sub: "Not checked in",          accentClass: "rose",
    },
    /*{
      icon: Clock,      label: "Late Arrivals",    value: late,      sub: "Checked in after 09:30",  accentClass: "amber",
    },
    {
      icon: TrendingUp, label: "On-Time Rate",     value: `${onTimePct}%`, sub: "Punctuality score", accentClass: "green",
    },*/
  ];

  return (
    <main className="w-full px-4 sm:px-6 py-6 space-y-5">
      <div className="ml-auto flex items-center gap-2 pb-1 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
              <Activity size={11} className="text-emerald-500" />
              <span className="font-semibold">Live Data</span>
            </div>
            <button className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-emerald-600 bg-white border border-slate-200 hover:border-emerald-300 rounded-lg px-3 py-1.5 transition-all font-semibold">
              <Download size={11} />
              Export All
            </button>
          </div>

        {/* Tab body */}
        <div className="p-4 sm:p-6">
          {activeTab === "daily" && (
            <DailyLogsTab
              logs={logs}
              loading={dailyLoading}
              changeStatus={changeStatus}
            />
          )}
          {activeTab === "monthly" && (
            <MonthlyAnalyticsTab
              data={monthlyData}
              loading={monthlyLoading}
            />
          )}
        </div>
      </main>
  );
}
