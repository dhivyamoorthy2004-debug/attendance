// ─────────────────────────────────────────────────────────────────────────────
// hooks/useAttendance.js
// Custom hooks that wrap the service layer. Components import these,
// never the service directly — so swapping mock → real is a one-line change.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from "react";
import {
  fetchDailyLogs,
  fetchMonthlyData,
  updateAttendanceStatus,
  uploadBiometricLog,
  fetchBiometricStatus,
} from "../services/attendanceService";

// ─── useDailyLogs ─────────────────────────────────────────────────────────────
export function useDailyLogs(date) {
  const [logs, setLogs]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    setLoading(true);
    fetchDailyLogs(date)
      .then(setLogs)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [date]);

  // HR override — optimistic local update + backend sync
  const changeStatus = useCallback(async (employeeId, newStatus) => {
    setLogs((prev) =>
      prev.map((r) => (r.Id === employeeId ? { ...r, Status: newStatus } : r))
    );
    try {
      await updateAttendanceStatus(employeeId, date, newStatus);
    } catch (e) {
      console.error("Status update failed:", e.message);
      // Optional: revert optimistic update here
    }
  }, [date]);

  return { logs, loading, error, changeStatus };
}

// ─── useMonthlyData ───────────────────────────────────────────────────────────
export function useMonthlyData(month) {
  const [data, setData]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    setLoading(true);
    fetchMonthlyData(month)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [month]);

  return { data, loading, error };
}

// ─── useBiometricUpload ───────────────────────────────────────────────────────
export function useBiometricUpload() {
  const [file, setFile]       = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult]   = useState(null); // { imported, errors }
  const [error, setError]     = useState("");

  const selectFile = (f) => {
    if (!f) return;
    if (!f.name.endsWith(".txt")) {
      setError("Only .txt biometric log files are accepted.");
      return;
    }
    setError("");
    setFile(f);
    setResult(null);
  };

  const processFile = async () => {
    if (!file || loading || result) return;
    setLoading(true);
    setError("");
    try {
      const res = await uploadBiometricLog(file);
      setResult(res);
    } catch (e) {
      setError(e.message || "Upload failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setFile(null); setResult(null); setError(""); };

  return { file, loading, result, error, selectFile, processFile, reset };
}

// ─── useBiometricStatus ───────────────────────────────────────────────────────
export function useBiometricStatus() {
  const [status, setStatus] = useState({ synced: false, lastSync: null });

  useEffect(() => {
    fetchBiometricStatus().then(setStatus).catch(() => {});
    const interval = setInterval(() => {
      fetchBiometricStatus().then(setStatus).catch(() => {});
    }, 30_000); // re-poll every 30s
    return () => clearInterval(interval);
  }, []);

  return status;
}
