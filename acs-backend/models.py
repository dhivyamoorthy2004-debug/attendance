"""this module defines the database models for the attendance tracking system."""

from sqlalchemy import DATE, TIME, Column, Integer, String, Date, Time
from database import Base

class Employee(Base):
    """ "Model representing an employee in the system."""

    __tablename__ = "Employees"

    Id = Column(Integer, primary_key=True, index=True)

    Employee_Id = Column(String, unique=True, index=True)
    Employee_Name = Column(String)
    Designation = Column(String)
    Joining_Date = Column(Date)
    Email = Column(String, unique=True, index=True)
    Phone_Number = Column(String)


class AttendanceLog(Base):
    """Model representing an attendance log entry."""

    __tablename__ = "Attendance_Logs"
    No = Column(Integer, primary_key=True, index=True)
    TM_NO = Column(Integer, nullable=False)
    BM_NO_EMP_NO = Column(Integer, nullable=False)
    EMP_Name = Column(String, nullable=True)
    GM_NO = Column(Integer, nullable=False)
    Mode = Column(Integer, nullable=False)
    IN_OUT = Column(Integer, nullable=False)
    AntiPass = Column(Integer, nullable=False)
    Proxy_Work = Column(Integer, nullable=False)
    Date = Column(DATE, nullable=False)
    Time = Column(TIME, nullable=False)


class AttendanceSummary(Base):
    """Model representing an attendance summary entry."""

    __tablename__ = "Attendance_Summary"

    Id = Column(Integer, primary_key=True, index=True)
    Employee_Id = Column(String)
    Employee_Name = Column(String)
    Attendance_Date = Column(Date)
    Check_In = Column(Time)
    Check_Out = Column(Time)
    Total_Hours = Column(String)
    Status = Column(String)
    Work_Mode = Column(String)
