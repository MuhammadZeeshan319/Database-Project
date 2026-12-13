"""T4 probe: what still works through mongos during a phase of the SPOF test.

    python src/t4_probe.py --phase config_down --seconds 20 [--admin]
Runs Q2 reads and w:"majority" inserts through mongos for --seconds, counts successes and errors;
with --admin also tries a metadata operation (sharding a new collection) with a 15 s limit.
Appends one row to results/t4_results.csv.
"""
import argparse
import csv
import os
import random
import time

from pymongo import MongoClient
from pymongo.errors import PyMongoError
from pymongo.write_concern import WriteConcern

import config as C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--phase", required=True)
    ap.add_argument("--seconds", type=int, default=20)
    ap.add_argument("--admin", action="store_true")
    a = ap.parse_args()
    cl = MongoClient(C.MONGO_URI, serverSelectionTimeoutMS=5000, timeoutMS=8000)
    db = cl[C.DB_NAME]
    req = db.get_collection("requests", write_concern=WriteConcern(w="majority", wtimeout=5000))
    rng = random.Random(7)
    camp = {"M": (50001, 80000), "L": (50001, 80000), "F": (50001, 80000)}
    ok = {"read": 0, "write": 0}; err = {"read": 0, "write": 0}; last_err = ""
    end = time.time() + a.seconds
    i = 0
    while time.time() < end:
        i += 1
        campus = rng.choice(C.CAMPUSES)
        kind = "read" if i % 2 else "write"
        try:
            if kind == "read":
                list(db.enrollments.find({"campus": campus, "sid": rng.randint(*camp[campus])}))
            else:
                req.insert_one({"sid": rng.randint(50001, 80000), "campus": campus, "semester": "T4", "phase": a.phase})
            ok[kind] += 1
        except PyMongoError as e:
            err[kind] += 1; last_err = f"{type(e).__name__}: {str(e)[:150]}".replace(",", ";")
            time.sleep(0.5)
    admin = "not tried"
    if a.admin:
        try:
            cl.admin.command("shardCollection", f"{C.DB_NAME}.t4_new_{int(time.time())}", key={"campus": 1}, maxTimeMS=15000)
            admin = "succeeded"
        except PyMongoError as e:
            admin = f"failed ({type(e).__name__})"
    row = {"phase": a.phase, "seconds": a.seconds, "reads_ok": ok["read"], "reads_failed": err["read"],
           "writes_ok": ok["write"], "writes_failed": err["write"], "last_error": last_err,
           "metadata_op_shardCollection": admin}
    print("  ".join(f"{k}={v}" for k, v in row.items()))
    new = not os.path.exists("results/t4_results.csv")
    with open("results/t4_results.csv", "a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(row))
        if new:
            w.writeheader()
        w.writerow(row)


if __name__ == "__main__":
    main()
