import { NavLink } from "react-router-dom";
import { useState } from "react";
import "./Sidebar.css";

function Sidebar() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <div className="app">
      <aside className={`sidebar ${isOpen ? "open" : "closed"}`}>
        <div className="sidebar-header">
          <button onClick={() => setIsOpen(!isOpen)}>
            ☰
          </button>
        </div>

        {isOpen && (
          <ul>
            <li>
              <NavLink to = "/">Dashboard</NavLink>
            </li>
            <li>
              <NavLink to = "/employees">Employees</NavLink>
            </li>
            <li>
              <NavLink to = "/attendance">Attendance</NavLink>
            </li>
            <li>
              <NavLink to = "/reports">Reports</NavLink>
            </li>
          </ul>
        )}
      </aside>
        <main className="content"></main>
        </div>
  );
}

export default Sidebar;