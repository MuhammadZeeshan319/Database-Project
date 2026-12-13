"""T3 - correctness under concurrency: N clients race for the LAST seat of a course.

Each round: one Main course is set to capacity-1 (one seat left); N client processes wait on a
barrier and then all try to register a different student in that course at the same moment.

  --mode safe    our safeguard: ONE conditional atomic update {enrolled < capacity} -> $inc,
                 plus the enrollment insert, in a transaction with w:"majority" (the workload's code)
  --mode unsafe  read-check-write without the safeguard: read `enrolled`, check it in the
                 application, then $set enrolled = read + 1 and insert, no transaction, w:1

Rule to protect: never oversold -> at most one registration per round, and `enrolled`
equals the number of enrollments. Writes logs/t3_<mode>_rounds.csv and appends results/t3_results.csv.
Usage: python src/t3_last_seat.py --mode safe --clients 8 --rounds 20
"""
import argparse
import csv
import multiprocessing as mp
import os
import time

from pymongo import MongoClient, ReadPreference
from pymongo.errors import PyMongoError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

import config as C

SEM = "T3"


def client(wid, mode, courses, barrier, q):
    cl = MongoClient(C.MONGO_URI)
    db = cl[C.DB_NAME]
    wc_major = WriteConcern(w="majority", j=True, wtimeout=5000)
    for rnd, cid in enumerate(courses):
        sid = 800000 + rnd * 100 + wid
        doc = {"_id": f"t3-{mode}-{rnd}-{wid}", "sid": sid, "campus": "M", "cid": cid, "semester": SEM,
               "grade": None, "status": "registered", "src": "t3", "mode": mode, "round": rnd}
        barrier.wait()
        ok = False
        try:
            if mode == "safe":
                def txn(s):
                    if db.courses.find_one_and_update({"_id": cid, "$expr": {"$lt": ["$enrolled", "$capacity"]}},
                                                      {"$inc": {"enrolled": 1}}, session=s) is None:
                        return False
                    db.enrollments.insert_one(doc, session=s)
                    return True
                with cl.start_session() as s:
                    ok = s.with_transaction(txn, read_concern=ReadConcern("majority"), write_concern=wc_major,
                                            read_preference=ReadPreference.PRIMARY)
            else:
                c = db.courses.find_one({"_id": cid})                          # read
                if c["enrolled"] < c["capacity"]:                               # check in the application
                    db.courses.update_one({"_id": cid}, {"$set": {"enrolled": c["enrolled"] + 1}})   # write
                    db.enrollments.insert_one(doc)
                    ok = True
        except PyMongoError as e:
            q.put((rnd, wid, "error:" + type(e).__name__))
            continue
        q.put((rnd, wid, "registered" if ok else "full"))
    cl.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["safe", "unsafe"], required=True)
    ap.add_argument("--clients", type=int, default=8)
    ap.add_argument("--rounds", type=int, default=20)
    a = ap.parse_args()
    db = MongoClient(C.MONGO_URI)[C.DB_NAME]
    courses = [d["_id"] for d in db.courses.find({"campus": "M"}, {"_id": 1}).sort("_id", -1).limit(a.rounds)]
    db.enrollments.delete_many({"src": "t3", "mode": a.mode})
    for cid in courses:   # leave exactly one seat: enrolled = capacity - 1 (no real enrollments behind it)
        c = db.courses.find_one({"_id": cid})
        db.courses.update_one({"_id": cid}, {"$set": {"enrolled": c["capacity"] - 1}})

    ctx = mp.get_context("spawn")
    barrier, q = ctx.Barrier(a.clients), ctx.Queue()
    procs = [ctx.Process(target=client, args=(w, a.mode, courses, barrier, q)) for w in range(a.clients)]
    for p in procs:
        p.start()
    results = [q.get() for _ in range(a.clients * a.rounds)]
    for p in procs:
        p.join()

    rows, oversold_rounds, extra_seats, counter_wrong = [], 0, 0, 0
    os.makedirs("logs", exist_ok=True)
    for rnd, cid in enumerate(courses):
        told = sum(1 for r in results if r[0] == rnd and r[2] == "registered")
        errors = sum(1 for r in results if r[0] == rnd and r[2].startswith("error"))
        stored = db.enrollments.count_documents({"src": "t3", "mode": a.mode, "round": rnd})
        c = db.courses.find_one({"_id": cid})
        taken = stored                                   # seats actually given in this round
        oversold = taken > 1
        wrong = c["enrolled"] != c["capacity"] - 1 + stored
        oversold_rounds += oversold; extra_seats += max(0, taken - 1); counter_wrong += wrong
        rows.append({"mode": a.mode, "round": rnd, "course": cid, "clients": a.clients, "seats_left_before": 1,
                     "told_registered": told, "enrollments_stored": stored, "errors": errors,
                     "enrolled_after": c["enrolled"], "capacity": c["capacity"],
                     "oversold": oversold, "counter_disagrees_with_enrollments": wrong})
    with open(f"logs/t3_{a.mode}_rounds.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)
    summary = {"mode": a.mode, "clients": a.clients, "rounds": a.rounds,
               "registrations_granted": sum(r["enrollments_stored"] for r in rows),
               "rounds_oversold": oversold_rounds, "extra_seats_sold": extra_seats,
               "rounds_counter_wrong": counter_wrong,
               "max_enrolled_over_capacity": max(r["enrolled_after"] - r["capacity"] for r in rows),
               "errors": sum(r["errors"] for r in rows)}
    print("  ".join(f"{k}={v}" for k, v in summary.items()))
    new = not os.path.exists("results/t3_results.csv")
    with open("results/t3_results.csv", "a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(summary))
        if new:
            w.writeheader()
        w.writerow(summary)

    # put the courses back: real enrollments only (T3 rows removed), counters recomputed
    db.enrollments.delete_many({"src": "t3", "mode": a.mode})
    for cid in courses:
        n = db.enrollments.count_documents({"cid": cid, "status": "registered"})
        db.courses.update_one({"_id": cid}, {"$set": {"enrolled": n}})


if __name__ == "__main__":
    main()
