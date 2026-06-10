// ─────────────────────────────────────────────────────────────────────────────
// components/DailyLogsTab.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import { Filter, ChevronDown } from "lucide-react";
import { StatusBadge, SkeletonRow, EmptyState } from "./ui";

const FILTER_OPTIONS = ["All", "In-Office", "WFH", "Absent"];

export default function DailyLogsTab({ logs, loading, changeStatus }) {
  const [filter, setFilter] = useState("All");

  const visible = filter === "All" ? logs : logs.filter((r) => r.status === filter);

  return (
    <div>
      {/* Filter bar */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <Filter size={13} className="text-slate-400 shrink-0" />
        {FILTER_OPTIONS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1 rounded-full text-xs font-bold border transition-all
              ${filter === f
                ? "bg-emerald-500 text-white border-emerald-500 shadow-sm"
                : "bg-white text-slate-500 border-slate-200 hover:border-emerald-300 hover:text-emerald-600"
              }`}
          >
            {f}
          </button>
        ))}
        <span className="ml-auto text-slate-400 text-xs font-medium">{visible.length} records</span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              {["Emp ID", "Name", "Check In", "Check Out", "Total Hrs", "Status", "HR Action"].map((h) => (
                <th
                  key={h}
                  className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} cols={8} />)
            ) : visible.length === 0 ? (
              <EmptyState message="No attendance records for this filter." />
            ) : (
              visible.map((row) => (
                <tr
                  key={row.Id}
                  className="hover:bg-emerald-50/40 transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-xs text-emerald-600 font-bold">{row.Employee_Id}</td>
                  <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">{row.Employee_Name}</td>
                  <td className="px-4 py-3 font-mono text-slate-600 text-xs">{row.Check_In}</td>
                  <td className="px-4 py-3 font-mono text-slate-600 text-xs">{row.Check_Out}</td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{row.Total_Hours}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={row.Status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="relative inline-flex items-center">
                      <select
                        value={row.Work_Mode}
                        onChange={(e) => changeStatus(row.Id, e.target.value)}
                        className="appearance-none bg-slate-50 border border-slate-200 text-xs text-slate-700 rounded-lg pl-3 pr-7 py-1.5 font-semibold cursor-pointer hover:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-300 transition-all"
                      >
                        <option>In-Office</option>
                        <option>WFH</option>
                        <option>Absent</option>
                      </select>
                      <ChevronDown size={11} className="absolute right-2 text-slate-400 pointer-events-none" />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
