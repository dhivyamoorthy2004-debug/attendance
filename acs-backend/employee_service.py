import json
from datetime import datetime

from database import SessionLocal
from models import Employee

db = SessionLocal()

with open("data/employees.json", "r", encoding="utf-8") as f:
    data = json.load(f)

for emp in data["employees"]:

    existing = (
        db.query(Employee)
        .filter(Employee.Employee_Id == emp["employee_id"])
        .first()
    )

    if not existing:
        employee = Employee(
            Employee_Id=emp["employee_id"],
            Employee_Name=emp["full_name"],
            Designation=emp["job_title"],
            Joining_Date=datetime.strptime(
                emp["date_of_joining"],
                "%d-%m-%Y"
            ).date(),
            Email=emp["email_id"],
            Phone_Number=emp["phone_number"]
        )

        db.add(employee)

db.commit()
db.close()

print("Employees imported successfully")