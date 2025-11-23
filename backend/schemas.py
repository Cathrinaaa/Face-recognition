from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class UserRegister(BaseModel):
    username: str
    email: str
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    email: str

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class StudentBase(BaseModel):
    first_name: str
    last_name: str
    year: str
    email: str


class StudentCreate(StudentBase):
    pass


class StudentResponse(StudentBase):
    id: int
    face_encoding: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AttendanceResponse(BaseModel):
    id: int
    student_id: int
    time_in: datetime
    time_out: Optional[datetime]
    date: str

    class Config:
        from_attributes = True
