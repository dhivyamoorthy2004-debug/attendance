import { useState } from "react";
import "./Sidebar.css";

function App() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <div className="app">
      <div className={`sidebar ${isOpen ? "open" : "closed"}`}>
        <div className="sidebar-header">
          <button onClick={() => setIsOpen(!isOpen)}>
            ☰
          </button>
        </div>

        {isOpen && (
          <ul>
            <li>Dashboard</li>
            <li>Employees</li>
            <li>Attendance</li>
            <li>Reports</li>
          </ul>
        )}
      </div>

      <main className="content">
        
      </main>
    </div>
  );
}

export default App;