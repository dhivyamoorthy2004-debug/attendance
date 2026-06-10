// ─────────────────────────────────────────────────────────────────────────────
// components/ui.jsx
// Small, reusable presentational components used across the dashboard.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect } from "react";

// ─── Status Badge ─────────────────────────────────────────────────────────────
export function StatusBadge({ status }) {
  const styles = {
    "In-Office": "bg-emerald-500/15 text-emerald-700 border border-emerald-500/30",
    "WFH":       "bg-cyan-500/15 text-cyan-700 border border-cyan-500/30",
    "Absent":    "bg-rose-500/15 text-rose-700 border border-rose-500/30",
  };
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${styles[status] || "bg-slate-100 text-slate-500"}`}>
      {status}
    </span>
  );
}

// ─── Attendance % Progress Bar ────────────────────────────────────────────────
export function PctBar({ pct }) {
  const color =
    pct >= 95 ? "bg-emerald-500" :
    pct >= 80 ? "bg-amber-400"  :
                "bg-rose-500";
  const textColor =
    pct >= 95 ? "text-emerald-600" :
    pct >= 80 ? "text-amber-600"   :
                "text-rose-600";
  return (
    <div className="flex items-center gap-2 min-w-[110px]">
      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`text-xs font-bold font-mono w-9 text-right ${textColor}`}>
        {pct}%
      </span>
    </div>
  );
}

// ─── Stat Summary Card ────────────────────────────────────────────────────────
export function StatCard({ icon: Icon, label, value, sub, accentClass }) {
  const variants = {
    green:  { wrap: "bg-emerald-500/10 border-emerald-500/30", icon: "text-emerald-400", val: "text-emerald-600" },
    blue:   { wrap: "bg-cyan-500/10 border-cyan-500/30",       icon: "text-cyan-400",    val: "text-cyan-600"    },
    rose:   { wrap: "bg-rose-500/10 border-rose-500/30",       icon: "text-rose-400",    val: "text-rose-600"    },
    amber:  { wrap: "bg-amber-500/10 border-amber-500/30",     icon: "text-amber-400",   val: "text-amber-600"   },
    slate:  { wrap: "bg-slate-100 border-slate-200",           icon: "text-slate-500",   val: "text-slate-800"   },
  };
  const c = variants[accentClass] || variants.slate;
  return (
    <div className={`rounded-2xl border ${c.wrap} p-4 flex items-center gap-3 shadow-sm hover:shadow-md transition-shadow bg-white`}>
      <div className={`rounded-xl p-2.5 border ${c.wrap} shrink-0`}>
        <Icon size={20} className={c.icon} />
      </div>
      <div>
        <div className={`text-2xl font-extrabold tracking-tight ${c.val}`}>{value}</div>
        <div className="text-slate-600 text-xs font-semibold">{label}</div>
        {sub && <div className="text-slate-400 text-xs mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}

// ─── Live Clock ───────────────────────────────────────────────────────────────
export function LiveClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const p = (n) => String(n).padStart(2, "0");
  return (
    <div className="text-right">
      <div className="text-emerald-400 font-mono text-base font-bold tracking-widest">
        {p(now.getHours())}:{p(now.getMinutes())}:{p(now.getSeconds())}
      </div>
      <div className="text-slate-400 text-xs font-medium mt-0.5">
        {now.toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}
      </div>
    </div>
  );
}

// ─── Loading Skeleton Row ─────────────────────────────────────────────────────
export function SkeletonRow({ cols = 8 }) {
  return (
    <tr className="border-t border-slate-100 animate-pulse">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="h-3 bg-slate-200 rounded-full w-3/4" />
        </td>
      ))}
    </tr>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
export function EmptyState({ message = "No records found." }) {
  return (
    <tr>
      <td colSpan={99} className="py-12 text-center text-slate-400 text-sm">
        {message}
      </td>
    </tr>
  );
}
