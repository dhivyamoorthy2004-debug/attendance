// ─────────────────────────────────────────────────────────────────────────────
// components/MonthlyAnalyticsTab.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { Download } from "lucide-react";
import { PctBar, SkeletonRow, EmptyState } from "./ui";
import { downloadReport } from "../services/attendanceService";

export default function MonthlyAnalyticsTab({ data, loading }) {
  const handleDownload = (row) => {
    const month = row.month.replace(" ", "-"); // "May-2025"
    downloadReport(row.Employee_Id, month);
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200">
            {["Employee", "Month", "Working Days", "Present", "Leaves", "WFH Days", "Attendance %", "Report"].map((h) => (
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
            Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} cols={8} />)
          ) : data.length === 0 ? (
            <EmptyState message="No monthly data available." />
          ) : (
            data.map((row, i) => (
              <tr key={i} className="hover:bg-emerald-50/40 transition-colors">
                <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">{row.Employee_Name}</td>
                <td className="px-4 py-3 text-slate-500 text-xs font-semibold">{row.month}</td>
                <td className="px-4 py-3 text-center font-mono font-bold text-slate-700">{row.workingDays}</td>
                <td className="px-4 py-3 text-center">
                  <span className="font-extrabold text-emerald-600">{row.present}</span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="font-extrabold text-rose-500">{row.leaves}</span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="font-extrabold text-cyan-500">{row.wfhDays}</span>
                </td>
                <td className="px-4 py-3">
                  <PctBar pct={row.attendancePct} />
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => handleDownload(row)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-600 border border-slate-200 hover:border-emerald-300 rounded-lg px-3 py-1.5 transition-all hover:bg-emerald-50 whitespace-nowrap"
                  >
                    <Download size={11} />
                    Export
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
