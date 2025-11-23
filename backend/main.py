from fastapi import FastAPI, Depends, File, UploadFile, HTTPException, status, Form
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from database import get_db, Student, Attendance, User, engine, Base
from schemas import (
    StudentCreate, StudentResponse, AttendanceResponse,
    UserRegister, UserLogin, TokenResponse, UserResponse
)
from face_recognition_service import FaceRecognitionService
from auth import hash_password, verify_password, create_access_token, verify_token
import json

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Face Recognition Attendance System")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

face_service = FaceRecognitionService()


@app.post("/api/auth/register", response_model=TokenResponse)
def register(user_data: UserRegister, db: Session = Depends(get_db)):
    """Register a new user"""
    # Check if user exists
    existing_user = db.query(User).filter(
        (User.username == user_data.username) | (User.email == user_data.email)
    ).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Username or email already exists")

    # Create new user
    hashed_password = hash_password(user_data.password)
    db_user = User(
        username=user_data.username,
        email=user_data.email,
        hashed_password=hashed_password,
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    # Create access token
    access_token = create_access_token(data={"sub": str(db_user.id)})

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": UserResponse.model_validate(db_user),
    }


@app.post("/api/auth/login", response_model=TokenResponse)
def login(user_data: UserLogin, db: Session = Depends(get_db)):
    """Login user"""
    # Find user
    db_user = db.query(User).filter(User.username == user_data.username).first()
    if not db_user or not verify_password(user_data.password, db_user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    # Create access token
    access_token = create_access_token(data={"sub": str(db_user.id)})

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": UserResponse.model_validate(db_user),
    }


# Student Management Endpoints
@app.post("/api/students/", response_model=StudentResponse)
def create_student(
    first_name: str = Form(...),
    last_name: str = Form(...),
    year: str = Form(...),
    email: str = Form(...),
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(verify_token),
):
    """Create a new student and encode their face"""
    # Check if student already exists
    db_student = db.query(Student).filter(Student.email == email).first()
    if db_student:
        raise HTTPException(status_code=400, detail="Student with this email already exists")

    # Encode face from image
    image_bytes = image.file.read()
    face_encoding = face_service.encode_face_from_bytes(image_bytes)

    if not face_encoding:
        raise HTTPException(status_code=400, detail="No face detected in image")

    db_student = Student(
        first_name=first_name,
        last_name=last_name,
        year=year,
        email=email,
        face_encoding=face_encoding,
        user_id=current_user["user_id"],
    )
    db.add(db_student)
    db.commit()
    db.refresh(db_student)
    return db_student


@app.get("/api/students/", response_model=list[StudentResponse])
def get_students(
    db: Session = Depends(get_db),
    current_user: dict = Depends(verify_token),
):
    """Get all students"""
    students = db.query(Student).all()
    return students


@app.get("/api/students/{student_id}", response_model=StudentResponse)
def get_student(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(verify_token),
):
    """Get a specific student"""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return student


@app.delete("/api/students/{student_id}")
def delete_student(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(verify_token),
):
    """Delete a student"""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    db.delete(student)
    db.commit()
    return {"message": "Student deleted successfully"}


# Attendance Endpoints
@app.post("/api/attendance/check-in")
def check_in(image: UploadFile = File(...), db: Session = Depends(get_db)):
    """Check in using face recognition"""
    students = db.query(Student).all()
    if not students:
        raise HTTPException(status_code=400, detail="No students registered")

    known_encodings = [s.face_encoding for s in students]

    image_bytes = image.file.read()
    best_match_idx, confidence = face_service.recognize_face(image_bytes, known_encodings)

    if best_match_idx is None:
        raise HTTPException(status_code=401, detail="Face not recognized")

    student = students[best_match_idx]

    # Check if already checked in today
    current_time = datetime.now(timezone.utc)
    today = current_time.date().isoformat()
    existing_attendance = (
        db.query(Attendance)
        .filter(
            Attendance.student_id == student.id,
            Attendance.date == today,
            Attendance.time_out == None,
        )
        .first()
    )

    if existing_attendance:
        raise HTTPException(status_code=400, detail="Already checked in today")

    # Create attendance record with real-time current timestamp
    attendance = Attendance(
        student_id=student.id,
        time_in=current_time,
        date=today,
    )
    db.add(attendance)
    db.commit()
    db.refresh(attendance)

    return {
        "message": f"Check-in successful for {student.first_name} {student.last_name}",
        "student_id": student.id,
        "student_name": f"{student.first_name} {student.last_name}",
        "year": student.year,
        "time_in": attendance.time_in.isoformat() + "Z" if attendance.time_in else None,
        "confidence": confidence,
    }


@app.post("/api/attendance/check-out")
def check_out(image: UploadFile = File(...), db: Session = Depends(get_db)):
    """Check out using face recognition"""
    students = db.query(Student).all()
    if not students:
        raise HTTPException(status_code=400, detail="No students registered")

    known_encodings = [s.face_encoding for s in students]

    image_bytes = image.file.read()
    best_match_idx, confidence = face_service.recognize_face(image_bytes, known_encodings)

    if best_match_idx is None:
        raise HTTPException(status_code=401, detail="Face not recognized")

    student = students[best_match_idx]

    current_time = datetime.now(timezone.utc)
    today = current_time.date().isoformat()
    attendance = (
        db.query(Attendance)
        .filter(
            Attendance.student_id == student.id,
            Attendance.date == today,
            Attendance.time_out == None,
        )
        .first()
    )

    if not attendance:
        raise HTTPException(status_code=400, detail="No active check-in found for today")

    # Update with real-time current timestamp
    attendance.time_out = current_time
    db.commit()
    db.refresh(attendance)

    return {
        "message": f"Check-out successful for {student.first_name} {student.last_name}",
        "student_id": student.id,
        "student_name": f"{student.first_name} {student.last_name}",
        "year": student.year,
        "time_out": attendance.time_out.isoformat() + "Z" if attendance.time_out else None,
        "time_in": attendance.time_in.isoformat() + "Z" if attendance.time_in else None,
        "confidence": confidence,
    }


@app.get("/api/attendance/{student_id}", response_model=list[AttendanceResponse])
def get_attendance(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(verify_token),
    days: int = 7,
):
    """Get attendance records for a student"""
    start_date = (datetime.now(timezone.utc) - timedelta(days=days)).date().isoformat()
    records = (
        db.query(Attendance)
        .filter(Attendance.student_id == student_id, Attendance.date >= start_date)
        .all()
    )
    return records


@app.get("/api/attendance-report/")
def get_attendance_report(
    db: Session = Depends(get_db),
    current_user: dict = Depends(verify_token),
):
    """Get attendance report for all students"""
    students = db.query(Student).all()
    report = []

    today = datetime.now(timezone.utc).date().isoformat()

    for student in students:
        attendance = (
            db.query(Attendance)
            .filter(Attendance.student_id == student.id, Attendance.date == today)
            .first()
        )

        report.append(
            {
                "student_id": student.id,
                "name": f"{student.first_name} {student.last_name}",
                "year": student.year,
                "checked_in": attendance is not None,
                "time_in": (attendance.time_in.isoformat() + "Z") if attendance and attendance.time_in else None,
                "time_out": (attendance.time_out.isoformat() + "Z") if attendance and attendance.time_out else None,
            }
        )

    return report


@app.get("/api/health")
def health():
    """Health check endpoint"""
    return {"status": "healthy"}
