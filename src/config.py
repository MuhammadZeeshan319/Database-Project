"""Shared settings for the generator and the load generator."""
import os

MONGO_URI = os.environ.get("MONGO_URI", "mongodb://localhost:27017/?directConnection=true")
DB_NAME = "riphah"
SEED = 42

# Sizes taken from the Riphah design report (students per campus, ~900 courses).
CAMPUS_STUDENTS = {"M": 15000, "L": 9000, "F": 6000}
CAMPUS_COURSES = {"M": 450, "L": 270, "F": 180}
CAMPUS_FACULTY = {"M": 300, "L": 180, "F": 120}
CAMPUSES = list(CAMPUS_STUDENTS)

PAST_SEMESTERS = ["2024-FA", "2025-SP", "2025-FA", "2026-SP"]
COURSES_PER_SEMESTER = 2          # 4 semesters x 2 = 8 enrollments per student -> 240,000
CURRENT_SEMESTER = "2026-FA"      # the semester being registered during the benchmark
SEAT_CAPACITY = 100               # seats per course offering in the current semester
ELECTIVE_ELSEWHERE = 0.20         # share of courses taken at another campus

# Workload mix (identical for the baseline and the cluster).
OP_MIX = [
    ("read_enrollments", 0.65),   # Q2: a student's enrollments and grades, by key
    ("read_catalog",     0.10),   # Q4: faculty directory / course catalog lookup by key
    ("insert_request",   0.15),   # registration add/drop request (insert, w:1)
    ("register",         0.10),   # CRITICAL: seat check + enrollment, transaction, w:majority
]
