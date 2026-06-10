# ACS Attendance Tracker — Frontend

> React + Vite + Tailwind CSS frontend for the ACS Employee Attendance Management System.

---

## Project Structure

```
acs-attendance/
├── index.html
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── .env.example                   ← copy to .env and set VITE_API_BASE_URL
└── src/
    ├── main.jsx                   ← Vite entry point
    ├── App.jsx                    ← Root component (add React Router here)
    ├── index.css                  ← Tailwind base styles
    │
    ├── data/
    │   └── mockData.js            ← Placeholder data (DELETE when backend is ready)
    │
    ├── services/
    │   └── attendanceService.js   ← ALL API calls live here ← KEY FILE
    │
    ├── hooks/
    │   └── useAttendance.js       ← React hooks wrapping the service layer
    │
    ├── components/
    │   ├── ui.jsx                 ← Reusable: StatusBadge, StatCard, PctBar, LiveClock...
    │   ├── Header.jsx             ← Top bar with branding + biometric sync indicator
    │   ├── BiometricUpload.jsx    ← Drag & drop .txt upload card
    │   ├── DailyLogsTab.jsx       ← Today's punch table with HR override dropdown
    │   └── MonthlyAnalyticsTab.jsx← Monthly summary with % bars + export buttons
    │
    └── pages/
        └── Dashboard.jsx          ← Assembles all components, owns stat calculation
```

---

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev        # → http://localhost:3000
```

---

## Connecting Your Backend

All API logic is isolated in **`src/services/attendanceService.js`**.
Each function has a commented-out `// --- REAL ---` block ready to uncomment.

### Step-by-step

1. **Set your base URL** in `.env`:
   ```
   VITE_API_BASE_URL=http://localhost:5000/api
   ```

2. **Open** `src/services/attendanceService.js`.

3. For each function, **delete the mock block** and **uncomment the real block**:

   ```js
   // BEFORE (mock)
   export async function fetchDailyLogs(date) {
     return Promise.resolve(DAILY_LOGS);
   }

   // AFTER (real)
   export async function fetchDailyLogs(date) {
     return apiFetch(`/attendance/daily?date=${date}`);
   }
   ```

4. Once all functions are live, **delete** `src/data/mockData.js`.

---

## Required Backend Endpoints

| Method  | Path                                    | Description                          |
|---------|-----------------------------------------|--------------------------------------|
| GET     | `/api/attendance/daily?date=YYYY-MM-DD` | Today's punch logs for all employees |
| PATCH   | `/api/attendance/:employeeId`           | HR status override                   |
| GET     | `/api/attendance/monthly?month=YYYY-MM` | Monthly summary for all employees    |
| GET     | `/api/attendance/:employeeId/report`    | Download PDF/CSV report              |
| POST    | `/api/biometric/upload`                 | Upload raw `.txt` biometric file     |
| GET     | `/api/biometric/status`                 | Device sync status                   |

### Expected JSON shapes

**GET /api/attendance/daily** → `Array<DailyLog>`
```json
[
  {
    "id": "ACS001",
    "name": "Arjun Mehta",
    "department": "Engineering",
    "firstIn": "08:52",
    "lastOut": "18:10",
    "hours": "9h 18m",
    "status": "In-Office"
  }
]
```

**PATCH /api/attendance/:id** body:
```json
{ "date": "2025-06-04", "status": "WFH" }
```

**GET /api/attendance/monthly** → `Array<MonthlyRecord>`
```json
[
  {
    "id": "ACS001",
    "name": "Arjun Mehta",
    "month": "May 2025",
    "workingDays": 22,
    "present": 20,
    "leaves": 1,
    "wfhDays": 1,
    "attendancePct": 95
  }
]
```

**POST /api/biometric/upload** → multipart/form-data, field `file`
Response:
```json
{ "imported": 247, "errors": 0 }
```

**GET /api/biometric/status**:
```json
{ "synced": true, "lastSync": "2025-06-04T09:30:00Z", "deviceId": "BIO-001" }
```

---

## Suggested Backend Stack

| Layer       | Option A (Node.js)      | Option B (Python)   |
|-------------|-------------------------|---------------------|
| Framework   | Express.js              | FastAPI             |
| ORM         | Prisma / Sequelize      | SQLAlchemy          |
| Database    | PostgreSQL / MySQL      | PostgreSQL / MySQL  |
| File upload | Multer                  | python-multipart    |
| Auth (later)| JWT + bcrypt            | JWT + passlib       |

---

## Adding Authentication Later

1. Add a `Login.jsx` page in `src/pages/`
2. Store the JWT in `localStorage` (or httpOnly cookie for production)
3. In `attendanceService.js`, update the `apiFetch` helper to attach the token:
   ```js
   headers: {
     "Content-Type": "application/json",
     "Authorization": `Bearer ${localStorage.getItem("token")}`,
   }
   ```
4. Add `React Router` and a `PrivateRoute` wrapper in `App.jsx`
