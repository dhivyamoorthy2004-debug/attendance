// ─────────────────────────────────────────────────────────────────────────────
// App.jsx  —  root component
// Add React Router here later if you need login / multiple pages.
// ─────────────────────────────────────────────────────────────────────────────
import{Route, Routes} from "react-router-dom";    
import Header from "./components/Header";
import Dashboard from "./pages/Dashboard";
import Sidebar from "./components/Sidebar";
import Attendance from "./pages/Attendance";
import Employees from "./pages/Employees";

export default function App() {
  return (
    <div className="min-h-screen bg-gray-50 font-sans">
  <Header />

  <div className="flex">
    <Sidebar />

    <div className="flex-1">
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/employees" element={<Employees />} />
      </Routes>
    </div>
  </div>
</div>
  );
}
