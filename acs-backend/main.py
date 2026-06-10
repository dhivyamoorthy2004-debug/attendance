"""Main application file for the Attendance Tracker API."""

from fastapi import FastAPI, UploadFile, File, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from collections import defaultdict
from datetime import datetime
from database import engine
from database import get_db
import models
from models import Base



app = FastAPI()

Base.metadata.create_all(bind=engine)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # later you can restrict this
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    """Home endpoint to check if the API is running."""
    return {"message": "Attendance Tracker API Running"}


@app.post("/upload-attendance")
async def upload_attendance(
    file: UploadFile = File(...), db: Session = Depends(get_db)
):
    """Endpoint to upload attendance logs from a file."""

    content = await file.read()
    lines = content.decode("utf-16").splitlines()

    inserted = 0
    for line in lines:
        cols = line.split("\t")

        # skip header
        if cols[0] == "No" or len(cols) < 10:
            continue

        try:
            record = models.AttendanceLog(
                No=int(cols[0]),
                TM_NO=int(cols[1]),
                BM_NO_EMP_NO=int(cols[2]),
                EMP_Name=cols[3] if cols[3] else None,
                GM_NO=int(cols[4]),
                Mode=int(cols[5]),
                IN_OUT=int(cols[6]),
                AntiPass=int(cols[7]),
                Proxy_Work=int(cols[8]),
                Date=cols[9].split(" ")[0],
                Time=cols[9].split(" ")[1],
            )

            db.add(record)
            inserted += 1

        except Exception as e:  # pylint: disable=broad-except
            print(f"Error processing line: {line}. Error: {e}")
            continue
    db.commit()
    return {"message": f"Inserted {inserted} records successfully"}


@app.post("/generate-summary")
def generate_summary(db: Session = Depends(get_db)):
    """Endpoint to generate attendance summaries from the uploaded logs."""
    # Get all attendance logs
    logs = db.query(models.AttendanceLog).all()

    if not logs:
        return {"message": "No attendance logs found"}

    # Clear old summaries
    db.query(models.AttendanceSummary).delete()
    db.commit()

    # Group by Employee + Date
    grouped = defaultdict(list)

    for log in logs:
        key = (log.BM_NO_EMP_NO, log.Date)
        grouped[key].append(log)

    summary_count = 0

    # Generate summaries
    for (employee_id, attendance_date), records in grouped.items():

        times = [record.Time for record in records]

        check_in = min(times)
        check_out = max(times)

        total_seconds = (
            datetime.combine(attendance_date, check_out)
            - datetime.combine(attendance_date, check_in)
        ).seconds

        hours = total_seconds // 3600
        minutes = (total_seconds % 3600) // 60

        total_hours = f"{hours:02d}:{minutes:02d}"

        employee_name = records[0].EMP_Name or "Unknown"

        summary = models.AttendanceSummary(
            Employee_Id=str(employee_id),
            Employee_Name=employee_name,
            Attendance_Date=attendance_date,
            Check_In=check_in,
            Check_Out=check_out,
            Total_Hours=total_hours,
            Status="Present",
            Work_Mode="In-Office",
        )

        db.add(summary)
        summary_count += 1

    db.commit()

    return {
        "message": "Attendance summary generated successfully",
        "records_created": summary_count,
    }


@app.get("/attendance")
def get_attendance(db: Session = Depends(get_db)):
    """Endpoint to retrieve all attendance summaries."""
    return db.query(models.AttendanceSummary).all()
@app.get("/employees")
def get_employees(db: Session = Depends(get_db)):
    """Endpoint to retrieve all employees."""
    return db.query(models.Employee).all()