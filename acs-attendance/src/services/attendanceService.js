// ─────────────────────────────────────────────────────────────────────────────
// services/attendanceService.js
//
// All API calls live here. When your backend is ready:
//   1. Set VITE_API_BASE_URL in your .env file
//   2. Uncomment the real fetch blocks and delete the mock fallbacks.
// ─────────────────────────────────────────────────────────────────────────────

import { DAILY_LOGS, MONTHLY_DATA } from "../data/mockData";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

// Helper ─ shared fetch wrapper with error handling
async function apiFetch(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `API error ${res.status}`);
  }
  return res.json();
}

// ─── Daily Attendance ─────────────────────────────────────────────────────────

/**
 * Fetch today's attendance logs.
 * @param {string} date  ISO date string, e.g. "2025-06-04"
 * @returns {Promise<Array>}
 *
 * Real endpoint: GET /api/attendance/daily?date=2025-06-04
 */
export async function fetchDailyLogs(date) {
  
   return apiFetch("/attendance");
}

/**
 * Update a single employee's attendance status (HR override).
 * @param {string} employeeId
 * @param {string} date
 * @param {string} status  "In-Office" | "WFH" | "Absent"
 * @returns {Promise<Object>}
 *
 * Real endpoint: PATCH /api/attendance/:employeeId
 */
export async function updateAttendanceStatus(employeeId, date, status) {
  // --- MOCK ---
  console.log(`[MOCK] PATCH /attendance/${employeeId}`, { date, status });
  return Promise.resolve({ success: true });

  // --- REAL ---
  // return apiFetch(`/attendance/${employeeId}`, {
  //   method: "PATCH",
  //   body: JSON.stringify({ date, status }),
  // });
}

// ─── Monthly Analytics ────────────────────────────────────────────────────────

/**
 * Fetch monthly summary for all employees.
 * @param {string} month  e.g. "2025-05"
 * @returns {Promise<Array>}
 *
 * Real endpoint: GET /api/attendance/monthly?month=2025-05
 */
export async function fetchMonthlyData(month) {
  // --- MOCK ---
  return Promise.resolve(MONTHLY_DATA);

  // --- REAL ---
  // return apiFetch(`/attendance/monthly?month=${month}`);
}

/**
 * Download a single employee's monthly report as a PDF/CSV blob.
 * @param {string} employeeId
 * @param {string} month
 *
 * Real endpoint: GET /api/attendance/:employeeId/report?month=2025-05
 */
export async function downloadReport(employeeId, month) {
  // --- MOCK ---
  console.log(`[MOCK] Download report for ${employeeId}, month: ${month}`);
  return Promise.resolve();

  // --- REAL ---
  // const res = await fetch(`${BASE_URL}/attendance/${employeeId}/report?month=${month}`);
  // const blob = await res.blob();
  // const url = URL.createObjectURL(blob);
  // const a = document.createElement("a");
  // a.href = url;
  // a.download = `report_${employeeId}_${month}.pdf`;
  // a.click();
  // URL.revokeObjectURL(url);
}

// ─── Biometric Upload ─────────────────────────────────────────────────────────

/**
 * Upload a raw biometric .txt log file for HR processing.
 * @param {File} file
 * @returns {Promise<{ imported: number, errors: number }>}
 *
 * Real endpoint: POST /api/biometric/upload  (multipart/form-data)
 */
export async function uploadBiometricLog(file) {
  // --- MOCK ---
  await new Promise((r) => setTimeout(r, 2200));
  return { imported: 247, errors: 0 };

  // --- REAL ---
  // const form = new FormData();
  // form.append("file", file);
  // const res = await fetch(`${BASE_URL}/biometric/upload`, { method: "POST", body: form });
  // if (!res.ok) throw new Error("Upload failed");
  // return res.json();
}

// ─── Biometric Sync Status ────────────────────────────────────────────────────

/**
 * Poll biometric device sync status.
 * Real endpoint: GET /api/biometric/status
 */
export async function fetchBiometricStatus() {
  // --- MOCK ---
  return Promise.resolve({ synced: true, lastSync: new Date().toISOString(), deviceId: "BIO-001" });

  // --- REAL ---
  // return apiFetch("/biometric/status");
}
