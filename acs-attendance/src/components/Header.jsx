// ─────────────────────────────────────────────────────────────────────────────
// components/Header.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { Building2 } from "lucide-react";
import { LiveClock } from "./ui";
import { useBiometricStatus } from "../hooks/useAttendance";

export default function Header() {
  const { synced, lastSync } = useBiometricStatus();

  const lastSyncLabel = lastSync
    ? new Date(lastSync).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
    : "—";

  return (
    <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-40 shadow-lg">
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">

        {/* Brand */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-emerald-500 rounded-xl p-2 shrink-0">
            <Building2 size={20} className="text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-white font-extrabold text-base sm:text-lg leading-tight tracking-tight truncate">
              ACS <span className="text-emerald-400">·</span> Ananthan Cloud Solutions
            </h1>
            <p className="text-slate-500 text-xs font-medium tracking-wide hidden sm:block">
              Employee Attendance Management System
            </p>
          </div>
        </div>

        {/* Right cluster */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Biometric sync indicator */}
          <div
            className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-full px-3 py-1.5"
            title={`Last sync: ${lastSyncLabel}`}
          >
            <span className="relative flex h-2.5 w-2.5">
              {synced && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  synced ? "bg-emerald-500" : "bg-slate-500"
                }`}
              />
            </span>
            <span
              className={`text-xs font-semibold tracking-wide ${
                synced ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              {synced ? "BIOMETRIC SYNCED" : "SYNC OFFLINE"}
            </span>
          </div>

          <div className="hidden sm:block w-px h-8 bg-slate-700" />
          <LiveClock />
        </div>
      </div>
    </header>
  );
}
