import { useEffect, useState } from "react";

export default function Employees() {
  const [employees, setEmployees] = useState([]);

  useEffect(() => {
    fetch("http://localhost:8000/employees")
      .then((res) => res.json())
      .then((data) => setEmployees(data));
  }, []);

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">Employees</h2>

      <table className="w-full border">
        <thead>
          <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Designation</th>
            <th>Email</th>
            <th>Phone</th>
          </tr>
        </thead>

        <tbody>
          {employees.map((emp) => (
            <tr key={emp.Employee_Id}>
              <td>{emp.Employee_Id}</td>
              <td>{emp.Employee_Name}</td>
              <td>{emp.Designation}</td>
              <td>{emp.Email}</td>
              <td>{emp.Phone_Number}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}