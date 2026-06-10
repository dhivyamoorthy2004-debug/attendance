// ─────────────────────────────────────────────────────────────────────────────
// App.jsx  —  root component
// Add React Router here later if you need login / multiple pages.
// ─────────────────────────────────────────────────────────────────────────────

import Header from "./components/Header";
import Dashboard from "./pages/Dashboard";
import Sidebar from "./components/Sidebar";
export default function App() {
  return (
    <div className="min-h-screen bg-gray-50 font-sans">
  <Header />

  <div className="flex">
    <Sidebar />

    <div className="flex-1">
      <Dashboard />
    </div>
  </div>
</div>
  );
}
