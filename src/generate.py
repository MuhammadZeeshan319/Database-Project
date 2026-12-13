"""Reproducible data generator for the Riphah distributed-database project.

Creates the `riphah` database with:
  students         30,000   (Main 15,000 / Lahore 9,000 / Faisalabad 6,000)
  enrollments     240,000   (8 per student over 4 past semesters)
  courses             900   (with seat counts for the current semester)
  faculty_public      600   (directory fields)
  faculty_payroll     600   (salary / bank account - vertical fragment)
  requests              0   (filled by the load generator)

The same seed always produces the same data.
Usage:  python src/generate.py [--seed 42]
"""
import argparse
import random
import time

from pymongo import ASCENDING, MongoClient

import config as C
import sharding

FIRST = ["Ali", "Ahmed", "Usman", "Bilal", "Hamza", "Zain", "Fatima", "Ayesha", "Hira", "Sana",
         "Maryam", "Zara", "Hassan", "Hussain", "Saad", "Omer", "Iqra", "Noor", "Areeba", "Danish",
         "Farhan", "Subhan", "Zeeshan", "Rabia", "Mehwish", "Kashif", "Imran", "Sadia", "Laiba", "Taha"]
LAST = ["Khan", "Ahmed", "Malik", "Butt", "Chaudhry", "Sheikh", "Qureshi", "Raza", "Iqbal", "Hashmi",
        "Javed", "Aslam", "Siddiqui", "Mirza", "Abbasi", "Rana", "Bhatti", "Awan", "Shah", "Naqvi"]
PROGRAMS = ["BSCS", "BSSE", "BSIT", "BSAI", "BSDS", "BBA", "BSAF", "BSMath", "BSPhysics", "BSEnglish",
            "BSPsych", "BSMedia", "BSBio", "BSChem", "BEEE", "BSN", "DPT", "MBBS", "BDS", "PharmD"]
DEPTS = {"CS": "Computing", "SE": "Software Engineering", "MG": "Management", "MT": "Mathematics",
         "PH": "Physics", "EN": "English", "PS": "Psychology", "MD": "Media Studies",
         "BI": "Biology", "CH": "Chemistry", "EE": "Electrical Engineering", "NR": "Nursing",
         "RS": "Rehabilitation Sciences", "MB": "Medicine", "DN": "Dentistry", "PM": "Pharmacy"}
TOPICS = ["Foundations", "Methods", "Systems", "Theory", "Design", "Analysis", "Practice",
          "Applications", "Principles", "Seminar", "Laboratory", "Project"]
GRADES = ["A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D", "F"]
GRADE_W = [12, 10, 14, 16, 12, 10, 9, 7, 6, 4]
STATUS = ["Active", "Graduated", "Suspended"]
STATUS_W = [85, 10, 5]
BATCH = 5000


def name(rng):
    return f"{rng.choice(FIRST)} {rng.choice(LAST)}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=C.SEED)
    args = ap.parse_args()
    rng = random.Random(args.seed)

    client = MongoClient(C.MONGO_URI)
    client.drop_database(C.DB_NAME)
    sharded = sharding.is_mongos(client)
    if sharded:                      # Deliverable 2: connected to mongos -> shard before loading
        sharding.setup(client)
    db = client[C.DB_NAME]
    t0 = time.time()

    # ---- courses ---------------------------------------------------------
    courses, by_campus = [], {c: [] for c in C.CAMPUSES}
    dept_codes = list(DEPTS)
    for campus, n in C.CAMPUS_COURSES.items():
        for i in range(n):
            code = dept_codes[i % len(dept_codes)]
            cid = f"{campus}-{code}{100 + i}"
            courses.append({
                "_id": cid, "campus": campus, "dept": DEPTS[code],
                "title": f"{DEPTS[code]} {rng.choice(TOPICS)} {1 + i % 4}",
                "credits": rng.choice([2, 3, 3, 3, 4]),
                "semester": C.CURRENT_SEMESTER,
                "capacity": C.SEAT_CAPACITY, "enrolled": 0,
            })
            by_campus[campus].append(cid)
    db.courses.insert_many(courses)

    # ---- students (campus assignment shuffled so SID does not reveal campus) ----
    campus_list = [c for c, n in C.CAMPUS_STUDENTS.items() for _ in range(n)]
    rng.shuffle(campus_list)
    students = []
    for i, campus in enumerate(campus_list):
        sid = 50001 + i
        nm = name(rng)
        students.append({
            "_id": sid, "campus": campus, "name": nm,
            "program": rng.choice(PROGRAMS),
            "cgpa": round(min(4.0, max(0.0, rng.gauss(2.9, 0.6))), 2),
            "status": rng.choices(STATUS, STATUS_W)[0],
            "email": f"{nm.split()[0].lower()}.{sid}@students.riphah.example",
            "admitYear": rng.choice([2022, 2023, 2024, 2025]),
        })
    for k in range(0, len(students), BATCH):
        db.students.insert_many(students[k:k + BATCH], ordered=False)

    # ---- enrollments (derived from the student's campus) ----------------------
    others = {c: [x for o in C.CAMPUSES if o != c for x in by_campus[o]] for c in C.CAMPUSES}
    batch, total_enr = [], 0
    for s in students:
        for sem in C.PAST_SEMESTERS:
            taken = set()
            while len(taken) < C.COURSES_PER_SEMESTER:
                pool = others[s["campus"]] if rng.random() < C.ELECTIVE_ELSEWHERE else by_campus[s["campus"]]
                taken.add(rng.choice(pool))
            for cid in sorted(taken):
                batch.append({"sid": s["_id"], "campus": s["campus"], "cid": cid, "semester": sem,
                              "grade": rng.choices(GRADES, GRADE_W)[0], "status": "completed"})
        if len(batch) >= BATCH:
            db.enrollments.insert_many(batch, ordered=False)
            total_enr += len(batch)
            batch = []
    if batch:
        db.enrollments.insert_many(batch, ordered=False)
        total_enr += len(batch)

    # ---- faculty: vertical fragmentation into public + payroll -------------
    pub, pay, fid = [], [], 1001
    for campus, n in C.CAMPUS_FACULTY.items():
        for _ in range(n):
            nm = name(rng)
            pub.append({"_id": fid, "name": nm, "dept": rng.choice(list(DEPTS.values())),
                        "campus": campus, "phone": f"051-{rng.randint(1000000, 9999999)}",
                        "email": f"{nm.split()[0].lower()}.{fid}@riphah.example"})
            pay.append({"_id": fid, "salary": rng.randrange(120000, 650000, 5000),
                        "bankAccount": f"TESTBANK-{rng.randint(10**9, 10**10 - 1)}"})
            fid += 1
    db.faculty_public.insert_many(pub)
    db.faculty_payroll.insert_many(pay)

    # ---- indexes (the enrollment index matches the planned shard key) -------
    db.students.create_index([("campus", ASCENDING), ("_id", ASCENDING)])
    db.enrollments.create_index([("campus", ASCENDING), ("sid", ASCENDING)])
    # "a student registers in a course at most once per semester". On a sharded collection a
    # unique index must start with the shard key, so the cluster adds `campus` in front; the
    # rule is the same because a student's campus never changes.
    uniq = [("sid", ASCENDING), ("cid", ASCENDING), ("semester", ASCENDING)]
    if sharded:
        uniq = [("campus", ASCENDING)] + uniq
    db.enrollments.create_index(uniq, unique=True)
    db.enrollments.create_index([("cid", ASCENDING), ("semester", ASCENDING)])
    db.requests.create_index([("campus", ASCENDING), ("sid", ASCENDING)])

    counts = {n: db[n].count_documents({}) for n in
              ["students", "enrollments", "courses", "faculty_public", "faculty_payroll"]}
    print("Loaded:", counts)
    print(f"Total documents: {sum(counts.values()):,}  ({time.time() - t0:.1f}s, seed={args.seed})")


if __name__ == "__main__":
    main()
