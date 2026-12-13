"""After all tests: is the registration rule intact for every course?

For each course: enrolled <= capacity, and enrolled == number of 'registered' enrollments.
Writes results/invariants_after_tests.csv (one summary row).
"""
import csv

from pymongo import MongoClient

import config as C


def main():
    db = MongoClient(C.MONGO_URI)[C.DB_NAME]
    counts = {d["_id"]: d["n"] for d in db.enrollments.aggregate(
        [{"$match": {"status": "registered"}}, {"$group": {"_id": "$cid", "n": {"$sum": 1}}}])}
    over, mismatch, total = [], [], 0
    for c in db.courses.find({}, {"enrolled": 1, "capacity": 1}):
        total += 1
        n = counts.get(c["_id"], 0)
        if c["enrolled"] > c["capacity"]:
            over.append(c["_id"])
        if c["enrolled"] != n:
            mismatch.append(f"{c['_id']}({c['enrolled']}vs{n})")
    row = {"courses_checked": total, "registered_enrollments": sum(counts.values()),
           "courses_over_capacity": len(over), "courses_counter_mismatch": len(mismatch),
           "examples": " ".join(mismatch[:5])}
    print("  ".join(f"{k}={v}" for k, v in row.items()))
    with open("results/invariants_after_tests.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(row))
        w.writeheader(); w.writerow(row)


if __name__ == "__main__":
    main()
