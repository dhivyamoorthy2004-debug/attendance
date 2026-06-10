# schemas.py

from pydantic import BaseModel
from datetime import date, time

class AttendanceSummaryResponse(BaseModel):
    Employee_Id: str
    Employee_Name: str
    Attendance_Date: date
    Check_In: time
    Check_Out: time
    Total_Hours: str
    Status: str
    Work_Mode: str

    class Config:
        from_attributes = True